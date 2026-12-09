import "server-only";
import { tripoService, type OAuthService } from "./config";
import { seal, unseal } from "./seal";

// The DM's sign-in to a 3D service (Tripo Studio or Rapid Assets). The app registers itself with
// the service's sign-in server once (dynamic client registration, a public client with PKCE), the
// DM approves it on the service's own page, and the server keeps the tokens sealed in the DM's own
// row (tripo_connections or rapid_connections). Every function defaults to Tripo.

type Supabase = Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>;
export type Tokens = { access_token: string; refresh_token?: string; expires_at: number };

const form = (o: Record<string, string>) => new URLSearchParams(o).toString();

async function post(url: string, body: string, type: string) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": type, accept: "application/json" }, body, signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { ok: res.ok, status: res.status, json };
}

/** Registers this app with Tripo for this callback address, once. Returns the client id. */
export async function ensureClient(supabase: Supabase, userId: string, redirectUri: string, svc: OAuthService = tripoService()): Promise<string> {
  const { data: row } = await supabase.from(svc.table).select("client_id, redirect_uri").eq("user_id", userId).maybeSingle();
  if (row?.client_id && row.redirect_uri === redirectUri) return row.client_id;
  const r = await post(
    svc.register,
    JSON.stringify({
      client_name: "DM Tool",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: svc.scopes.join(" "),
    }),
    "application/json",
  );
  const clientId = typeof r.json.client_id === "string" ? r.json.client_id : "";
  if (!clientId) throw new Error(`${svc.label} didn't accept the app (${r.status}). Try again in a minute.`);
  const { error } = await supabase.from(svc.table).upsert({ user_id: userId, client_id: clientId, redirect_uri: redirectUri, tokens: "", expires_at: null, connected_at: null, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  return clientId;
}

export function authorizeUrl(clientId: string, redirectUri: string, challenge: string, state: string, svc: OAuthService = tripoService()) {
  const u = new URL(svc.authorize);
  u.search = form({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: svc.scopes.join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: svc.mcp,
  });
  return u.toString();
}

const toTokens = (j: Record<string, unknown>, old?: Tokens): Tokens | null => {
  if (typeof j.access_token !== "string") return null;
  const ttl = typeof j.expires_in === "number" ? j.expires_in : 3600;
  return { access_token: j.access_token, refresh_token: typeof j.refresh_token === "string" ? j.refresh_token : old?.refresh_token, expires_at: Date.now() + ttl * 1000 };
};

async function save(supabase: Supabase, userId: string, t: Tokens, first: boolean, svc: OAuthService) {
  const patch: { tokens: string; expires_at: string; updated_at: string; connected_at?: string } = { tokens: seal(t), expires_at: new Date(t.expires_at).toISOString(), updated_at: new Date().toISOString() };
  if (first) patch.connected_at = new Date().toISOString();
  const { error } = await supabase.from(svc.table).update(patch).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** Swaps the sign-in code for tokens and keeps them. */
export async function finishSignIn(supabase: Supabase, userId: string, code: string, verifier: string, svc: OAuthService = tripoService()) {
  const { data: row } = await supabase.from(svc.table).select("client_id, redirect_uri").eq("user_id", userId).maybeSingle();
  if (!row) throw new Error(`Start again from Connect ${svc.label}.`);
  const r = await post(
    svc.token,
    form({ grant_type: "authorization_code", code, redirect_uri: row.redirect_uri, client_id: row.client_id, code_verifier: verifier, resource: svc.mcp }),
    "application/x-www-form-urlencoded",
  );
  const t = toTokens(r.json);
  if (!t) throw new Error(`${svc.label} didn't finish the sign-in (${r.status}).`);
  await save(supabase, userId, t, true, svc);
}

export class NotConnected extends Error {
  constructor(message = "Connect Tripo first.") {
    super(message);
  }
}

/** A fresh access token, refreshed when it's about to run out. */
export async function accessToken(supabase: Supabase, userId: string, svc: OAuthService = tripoService()): Promise<string> {
  const { data: row } = await supabase.from(svc.table).select("client_id, tokens, connected_at").eq("user_id", userId).maybeSingle();
  const t = row?.tokens ? unseal<Tokens>(row.tokens) : null;
  if (!row || !t) throw new NotConnected(`Connect ${svc.label} first.`);
  if (t.expires_at - Date.now() > 60_000) return t.access_token;
  if (!t.refresh_token) throw new NotConnected(`Your ${svc.label} sign-in ran out. Connect ${svc.label} again.`);
  const r = await post(svc.token, form({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: row.client_id, resource: svc.mcp }), "application/x-www-form-urlencoded");
  const next = toTokens(r.json, t);
  if (next) {
    await save(supabase, userId, next, false, svc);
    return next.access_token;
  }
  // Another tab may have refreshed first (refresh tokens are single use): read it again.
  const { data: again } = await supabase.from(svc.table).select("tokens").eq("user_id", userId).maybeSingle();
  const t2 = again?.tokens ? unseal<Tokens>(again.tokens) : null;
  if (t2 && t2.expires_at - Date.now() > 60_000) return t2.access_token;
  await supabase.from(svc.table).update({ tokens: "", expires_at: null, connected_at: null }).eq("user_id", userId);
  throw new NotConnected(`Your ${svc.label} sign-in ran out. Connect ${svc.label} again.`);
}

/** Forget the sign-in on this side (Tripo keeps its own record until it expires). */
export async function disconnect(supabase: Supabase, userId: string, svc: OAuthService = tripoService()) {
  const { data: row } = await supabase.from(svc.table).select("client_id, tokens").eq("user_id", userId).maybeSingle();
  const t = row?.tokens ? unseal<Tokens>(row.tokens) : null;
  if (row && t?.refresh_token) {
    await post(svc.revoke, form({ token: t.refresh_token, client_id: row.client_id }), "application/x-www-form-urlencoded").catch(() => null);
  }
  await supabase.from(svc.table).update({ tokens: "", expires_at: null, connected_at: null }).eq("user_id", userId);
}

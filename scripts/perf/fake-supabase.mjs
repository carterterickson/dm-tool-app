// A stand-in Supabase for timing page switches without the real database.
// Every request waits LATENCY_MS, then answers with rows shaped from the
// query's `select`. GET /__stats lists the calls since the last /__reset.
import { createServer } from "node:http";
import { generateKeyPairSync, createSign, randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT ?? 54399);
const LATENCY_MS = Number(process.env.LATENCY_MS ?? 40);
export const WORLD = "11111111-1111-4111-8111-111111111111";
export const CAMPAIGN = "22222222-2222-4222-8222-222222222222";
export const SESSION = "33333333-3333-4333-8333-333333333333";
export const USER = "44444444-4444-4444-8444-444444444444";
const ids = { worlds: WORLD, campaigns: CAMPAIGN, sessions: SESSION, profiles: USER };

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const kid = `perf-${randomUUID()}`; // fresh per run so cached JWKS never hold a stale key
const jwk = { ...publicKey.export({ format: "jwk" }), alg: "ES256", kid, use: "sig", key_ops: ["verify"] };

const b64u = (b) => Buffer.from(b).toString("base64url");
function signJwt(payload) {
  const head = b64u(JSON.stringify({ alg: "ES256", typ: "JWT", kid }));
  const body = b64u(JSON.stringify(payload));
  const sig = createSign("SHA256").update(`${head}.${body}`).sign({ key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64u(sig)}`;
}

const user = { id: USER, aud: "authenticated", role: "authenticated", email: "perf@dmtool.test", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
export function session() {
  const now = Math.floor(Date.now() / 1000);
  const access_token = signJwt({ sub: USER, aud: "authenticated", role: "authenticated", email: user.email, iat: now, exp: now + 3600, session_id: randomUUID(), iss: `http://127.0.0.1:${PORT}/auth/v1` });
  return { access_token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user };
}

// Parse a PostgREST select like "id, name, campaigns(id, name)" into a tree.
function parseSelect(s) {
  const out = [];
  let i = 0;
  function list() {
    const items = [];
    let tok = "";
    while (i < s.length) {
      const c = s[i++];
      if (c === "(") { items.push({ name: tok.trim(), children: list() }); tok = ""; }
      else if (c === ")") break;
      else if (c === ",") { if (tok.trim()) items.push({ name: tok.trim() }); tok = ""; }
      else tok += c;
    }
    if (tok.trim()) items.push({ name: tok.trim() });
    return items;
  }
  out.push(...list());
  return out;
}
function key(name) {
  // alias:table!fk(...) → alias ; table!inner → table ; col::text → col
  const alias = name.includes(":") && !name.includes("::") ? name.split(":")[0] : null;
  const base = name.replace(/^[^:]*:(?!:)/, "").split("!")[0].split("::")[0].split("->")[0];
  return { out: (alias ?? base).trim(), table: base.trim() };
}
function value(col, table) {
  if (col === "id") return ids[table] ?? randomUUID();
  if (col === "world_id") return WORLD;
  if (col === "campaign_id") return CAMPAIGN;
  if (col === "session_id") return SESSION;
  if (col === "user_id" || col === "owner_id" || col === "created_by") return USER;
  if (col.endsWith("_id")) return null;
  if (col === "created_at" || col === "updated_at") return "2026-11-01T00:00:00Z";
  if (col.endsWith("_at")) return null;
  if (col === "tags" || col.endsWith("_ids") || col === "aliases") return [];
  if (/^(data|prep|fields|meta|settings|state|stats|body_json)$/.test(col)) return {};
  if (/^(number|count|level|cr|position|sort|rank|round)$/.test(col)) return 1;
  if (col.startsWith("is_") || col.startsWith("has_")) return false;
  if (col === "status") return "planned";
  if (col === "role") return "owner";
  if (col === "type" || col === "kind") return "npc";
  if (col === "visibility") return "dm";
  if (col === "name" || col === "title") return `Sample ${table}`;
  return "";
}
function row(items, table) {
  const r = {};
  for (const it of items) {
    if (it.name === "*") continue;
    const k = key(it.name);
    if (it.children) r[k.out] = [row(it.children, k.table)];
    else r[k.out] = value(k.out, table);
  }
  return r;
}

// Columns for `select=*` on tables the pages read whole.
const STAR = {
  sessions: "id, campaign_id, number, title, status, started_at, ended_at, prep, created_at",
};

// Tables that answer with no rows (no fight running, etc.).
// EMPTY_TABLES=entities,sessions,… adds more, e.g. to screenshot a brand-new account.
const EMPTY = new Set(["combats", ...(process.env.EMPTY_TABLES ?? "").split(",").filter(Boolean)]);

let calls = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/__stats") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(calls)); }
  if (url.pathname === "/__reset") { calls = []; return res.end("ok"); }
  if (url.pathname === "/__session") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(session())); }
  const t0 = Date.now();
  await new Promise((r) => setTimeout(r, LATENCY_MS));
  calls.push({ t: t0, method: req.method, path: url.pathname, q: url.search.slice(0, 120) });
  res.setHeader("content-type", "application/json");
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "*");
  res.setHeader("access-control-allow-methods", "*");
  if (req.method === "OPTIONS") return res.end();
  if (url.pathname === "/auth/v1/.well-known/jwks.json") return res.end(JSON.stringify({ keys: [jwk] }));
  if (url.pathname === "/auth/v1/user") return res.end(JSON.stringify(user));
  if (url.pathname.startsWith("/auth/v1/token")) return res.end(JSON.stringify(session()));
  if (url.pathname.startsWith("/rest/v1/rpc/")) return res.end("[]");
  if (url.pathname.startsWith("/rest/v1/")) {
    const table = url.pathname.slice("/rest/v1/".length);
    if (req.method !== "GET" && req.method !== "HEAD") { res.statusCode = 201; return res.end("[]"); }
    const raw = url.searchParams.get("select") ?? "id";
    if ((raw === "*" && !STAR[table]) || EMPTY.has(table)) return res.end("[]");
    const sel = parseSelect(raw === "*" ? STAR[table] : raw);
    const one = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    const r = row(sel, table);
    res.setHeader("content-range", "0-0/1");
    return res.end(JSON.stringify(one ? r : [r]));
  }
  if (url.pathname.startsWith("/storage/v1/")) return res.end("[]");
  res.statusCode = 404;
  res.end("{}");
});
server.listen(PORT, "127.0.0.1", () => console.log(`fake supabase on ${PORT}, latency ${LATENCY_MS}ms`));

import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { ModelGenerationRow } from "@/lib/supabase/types-models";
import { cleanAnswers, refPictures, type ModelKind } from "../catalog";
import { tripoPrompt } from "../tripo-prompt";
import { tripoReady } from "./config";
import { creditsThisMonth } from "./run";

export type TripoAccount = { ready: boolean; connected: boolean; monthCredits: number };
export type TripoTry = ModelGenerationRow & { modelUrl: string | null; renderUrl: string | null; inUse: boolean; requestName?: string };

/** Is Tripo set up on the server, is this DM signed in to it, and what they've spent this month. */
export async function tripoAccount(): Promise<TripoAccount> {
  const { supabase, user } = await requireUser();
  if (!tripoReady()) return { ready: false, connected: false, monthCredits: 0 };
  const [{ data: row }, monthCredits] = await Promise.all([
    supabase.from("tripo_connections").select("connected_at, tokens").eq("user_id", user.id).maybeSingle(),
    creditsThisMonth(supabase, user.id),
  ]);
  return { ready: true, connected: !!row?.connected_at && !!row.tokens, monthCredits };
}

async function withFiles(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], rows: ModelGenerationRow[], inUse: Map<string, string | null>): Promise<TripoTry[]> {
  const ids = rows.flatMap((r) => [r.model_asset_id, r.render_asset_id]).filter((x): x is string => !!x);
  const { data: as } = ids.length ? await supabase.from("assets").select("id, path").in("id", ids) : { data: [] as { id: string; path: string }[] };
  const path = new Map((as ?? []).map((a) => [a.id, a.path]));
  const paths = [...new Set(path.values())];
  const { data: signed } = paths.length ? await supabase.storage.from("assets").createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as [string, string]] : [])));
  const u = (id: string | null) => (id ? (url.get(path.get(id) ?? "") ?? null) : null);
  return rows.map((r) => ({ ...r, modelUrl: u(r.model_asset_id), renderUrl: u(r.render_asset_id), inUse: !!r.model_asset_id && inUse.get(r.request_id) === r.model_asset_id }));
}

/** Every try for one request, newest first, plus the prompt the app would write now. */
export async function requestTries(requestId: string) {
  const { supabase } = await requireUser();
  const [{ data: rows }, { data: req }, { data: secret }] = await Promise.all([
    supabase.from("model_generations").select("*").eq("request_id", requestId).order("created_at", { ascending: false }).limit(100),
    supabase.from("model_requests").select("id, kind, answers, model_asset_id, entity_id").eq("id", requestId).maybeSingle(),
    supabase.from("model_request_secrets").select("hidden").eq("request_id", requestId).maybeSingle(),
  ]);
  if (!req) return null;
  const answers = cleanAnswers(req.answers, req.kind as ModelKind);
  const written = tripoPrompt({ kind: req.kind as ModelKind, answers });
  let hasPortrait = refPictures(answers).length > 0;
  if (!hasPortrait && req.entity_id) {
    const { count } = await supabase.from("asset_links").select("asset_id", { count: "exact", head: true }).eq("entity_id", req.entity_id).eq("role", "portrait");
    hasPortrait = !!count;
  }
  const tries = await withFiles(supabase, rows ?? [], new Map([[req.id, req.model_asset_id]]));
  return { tries, prompt: written.prompt, negative: written.negative, hasHidden: !!secret?.hidden?.trim(), hasPortrait };
}

/** The world's Tripo log, newest first, with each request's name. */
export async function worldTries(worldId: string, limit = 200): Promise<TripoTry[]> {
  const { supabase } = await requireUser();
  const { data: rows } = await supabase.from("model_generations").select("*").eq("world_id", worldId).order("created_at", { ascending: false }).limit(limit);
  const reqIds = [...new Set((rows ?? []).map((r) => r.request_id))];
  const { data: reqs } = reqIds.length ? await supabase.from("model_requests").select("id, name, model_asset_id").in("id", reqIds) : { data: [] as { id: string; name: string; model_asset_id: string | null }[] };
  const name = new Map((reqs ?? []).map((r) => [r.id, r.name]));
  const tries = await withFiles(supabase, rows ?? [], new Map((reqs ?? []).map((r) => [r.id, r.model_asset_id])));
  return tries.map((t) => ({ ...t, requestName: name.get(t.request_id) ?? "Removed request" }));
}

import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { ModelGenerationRow } from "@/lib/supabase/types-models";
import { pictureAiReady } from "@/features/ai/picture-ai";
import { cleanAnswers, type ModelKind } from "../catalog";
import { tripoPrompt } from "../tripo-prompt";
import { tripoReady } from "./config";
import { PICTURE_LABEL, tripoPicture, type PictureKind } from "./picture";
import { picturePromptFor } from "./picture-prompt";
import { loreLooksFor } from "../lore-looks";
import { creditsThisMonth } from "./run";

export type TripoAccount = { ready: boolean; connected: boolean; monthCredits: number; rapid: { connected: boolean; monthCredits: number } };
/** The picture a "from a picture" try would send, with a short-lived link to show it. */
export type TripoPicturePreview = { kind: PictureKind; label: string; url: string };
export type PaintState = { ready: true; left: number } | { ready: false; why: string };
export type TripoTry = ModelGenerationRow & { modelUrl: string | null; renderUrl: string | null; inUse: boolean; requestName?: string };

/** Is Tripo set up on the server, is this DM signed in to Tripo and Rapid Assets, and what they've spent this month on each. */
export async function tripoAccount(): Promise<TripoAccount> {
  const { supabase, user } = await requireUser();
  if (!tripoReady()) return { ready: false, connected: false, monthCredits: 0, rapid: { connected: false, monthCredits: 0 } };
  const [{ data: row }, monthCredits, { data: rapidRow }, rapidCredits] = await Promise.all([
    supabase.from("tripo_connections").select("connected_at, tokens").eq("user_id", user.id).maybeSingle(),
    creditsThisMonth(supabase, user.id),
    // Before the Rapid Assets table exists (SQL not pasted yet) this errors and reads as not connected.
    supabase.from("rapid_connections").select("connected_at, tokens").eq("user_id", user.id).maybeSingle(),
    creditsThisMonth(supabase, user.id, "rapid"),
  ]);
  return { ready: true, connected: !!row?.connected_at && !!row.tokens, monthCredits, rapid: { connected: !!rapidRow?.connected_at && !!rapidRow.tokens, monthCredits: rapidCredits } };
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
    supabase.from("model_requests").select("id, world_id, kind, medium, answers, model_asset_id, entity_id").eq("id", requestId).maybeSingle(),
    supabase.from("model_request_secrets").select("hidden").eq("request_id", requestId).maybeSingle(),
  ]);
  if (!req) return null;
  const answers = cleanAnswers(req.answers, req.kind as ModelKind);
  // A picture request's words: every answer, condensed to 2,000 characters when longer (picture-prompt.ts).
  const pic = req.medium === "picture" ? await picturePromptFor(req.kind as ModelKind, answers, null, false, req.world_id) : null;
  const written = pic ? { prompt: pic.prompt, negative: "" } : tripoPrompt({ kind: req.kind as ModelKind, answers, looks: await loreLooksFor(req.world_id, req.kind as ModelKind, answers) });
  const [chosen, tries, paint] = await Promise.all([tripoPicture(supabase, req, answers), withFiles(supabase, rows ?? [], new Map([[req.id, req.model_asset_id]])), pictureAiReady()]);
  const { data: signed } = chosen ? await supabase.storage.from("assets").createSignedUrl(chosen.path, 3600) : { data: null };
  const picture: TripoPicturePreview | null = chosen && signed?.signedUrl ? { kind: chosen.kind, label: PICTURE_LABEL[chosen.kind], url: signed.signedUrl } : null;
  return { tries, medium: req.medium, condensed: pic && pic.how !== "as-is" ? { how: pic.how, from: pic.full } : null, prompt: written.prompt, negative: written.negative, hasHidden: !!secret?.hidden?.trim(), picture, paint: paint.ready ? { ready: true as const, left: paint.left } : { ready: false as const, why: paint.why } };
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

export type EntryPicture = { assetId: string; name: string; url: string; current: boolean };

/** An entry's pictures (the one in use first, then the others to switch to) and its picture tries. DM only. */
export async function entryPictures(entityId: string): Promise<{ pictures: EntryPicture[]; tries: TripoTry[] }> {
  const { supabase } = await requireUser();
  const { data: links } = await supabase.from("asset_links").select("asset_id, role, created_at").eq("entity_id", entityId).in("role", ["portrait", "other"]).order("created_at", { ascending: false }).limit(60);
  const ids = [...new Set((links ?? []).map((l) => l.asset_id))];
  const { data: assets } = ids.length ? await supabase.from("assets").select("id, name, path, kind, mime, tags").in("id", ids) : { data: [] };
  const images = (assets ?? []).filter((a) => a.kind === "image" && !(a.tags ?? []).includes("render"));
  const { data: signed } = images.length ? await supabase.storage.from("assets").createSignedUrls(images.map((a) => a.path), 3600) : { data: [] };
  const url = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as [string, string]] : [])));
  const current = new Set((links ?? []).filter((l) => l.role === "portrait").map((l) => l.asset_id));
  const pictures = images
    .map((a) => ({ assetId: a.id, name: a.name, url: url.get(a.path) ?? "", current: current.has(a.id) }))
    .filter((p) => p.url)
    .sort((a, b) => Number(b.current) - Number(a.current));
  const { data: reqs } = await supabase.from("model_requests").select("id, name, model_asset_id").eq("entity_id", entityId).eq("medium", "picture").limit(50);
  const reqIds = (reqs ?? []).map((r) => r.id);
  const { data: rows } = reqIds.length ? await supabase.from("model_generations").select("*").in("request_id", reqIds).order("created_at", { ascending: false }).limit(50) : { data: [] };
  const tries = await withFiles(supabase, rows ?? [], new Map());
  return { pictures, tries };
}

/** The world's picture tries (Assets → AI pictures), newest first, with each request's name. */
export async function worldPictureTries(worldId: string, limit = 100): Promise<TripoTry[]> {
  const all = await worldTries(worldId, 300);
  return all.filter((t) => t.preset === "picture").slice(0, limit);
}

import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { ModelRequestRow, ModelStatus } from "@/lib/supabase/types-models";
import { buildBrief } from "./brief";
import { cleanAnswers, type Answers, type ModelKind } from "./catalog";
import { entryContext } from "./prefill";

const HOUR = 3600;
type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

async function signMany(supabase: Client, paths: (string | null | undefined)[]) {
  const ps = [...new Set(paths.filter((p): p is string => !!p))];
  if (!ps.length) return new Map<string, string>();
  const { data } = await supabase.storage.from("assets").createSignedUrls(ps, HOUR);
  return new Map((data ?? []).flatMap((s) => (s.signedUrl && s.path ? [[s.path, s.signedUrl] as [string, string]] : [])));
}

export type ModelRequest = Omit<ModelRequestRow, "answers"> & { answers: Answers; entityType: string | null; renderUrl: string | null };

const ORDER: Record<ModelStatus, number> = { waiting: 0, changes: 1, approved: 2, building: 3, done: 4, declined: 5 };

/** Queue order: waiting first, then build order, then newest. */
export function queueSort(a: Pick<ModelRequestRow, "status" | "build_order" | "created_at">, b: Pick<ModelRequestRow, "status" | "build_order" | "created_at">) {
  return ORDER[a.status] - ORDER[b.status] || (a.build_order ?? 1e9) - (b.build_order ?? 1e9) || b.created_at.localeCompare(a.created_at);
}

async function withExtras(supabase: Client, rows: ModelRequestRow[]): Promise<ModelRequest[]> {
  const entityIds = [...new Set(rows.flatMap((r) => (r.entity_id ? [r.entity_id] : [])))];
  const renderIds = rows.flatMap((r) => (r.render_asset_id ? [r.render_asset_id] : []));
  const [{ data: ents }, { data: renders }] = await Promise.all([
    entityIds.length ? supabase.from("entities").select("id, type").in("id", entityIds) : Promise.resolve({ data: [] as { id: string; type: string }[] }),
    renderIds.length ? supabase.from("assets").select("id, path, thumb_path").in("id", renderIds) : Promise.resolve({ data: [] as { id: string; path: string; thumb_path: string | null }[] }),
  ]);
  const type = new Map((ents ?? []).map((e) => [e.id, e.type]));
  const renderPath = new Map((renders ?? []).map((a) => [a.id, a.thumb_path || a.path]));
  const urls = await signMany(supabase, [...renderPath.values()]);
  return rows.map((r) => ({
    ...r,
    answers: cleanAnswers(r.answers, r.kind),
    entityType: r.entity_id ? (type.get(r.entity_id) ?? null) : null,
    renderUrl: r.render_asset_id ? (urls.get(renderPath.get(r.render_asset_id) ?? "") ?? null) : null,
  }));
}

/** The DM's queue for a world. */
export async function listModelRequests(worldId: string): Promise<ModelRequest[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("model_requests").select("*").eq("world_id", worldId).limit(500);
  if (error) throw new Error(error.message);
  return withExtras(supabase, (data ?? []).sort(queueSort));
}

/** How many requests wait for the DM's decision. */
export async function waitingModelCount(worldId: string): Promise<number> {
  const { supabase } = await requireUser();
  const { count } = await supabase.from("model_requests").select("id", { count: "exact", head: true }).eq("world_id", worldId).eq("status", "waiting");
  return count ?? 0;
}

async function portraitPath(supabase: Client, entityId: string): Promise<string | null> {
  const { data: link } = await supabase.from("asset_links").select("asset_id").eq("entity_id", entityId).eq("role", "portrait").limit(1).maybeSingle();
  if (!link) return null;
  const { data: a } = await supabase.from("assets").select("path").eq("id", link.asset_id).maybeSingle();
  return a?.path ?? null;
}

export type EntryInfo = { id: string; type: string; name: string; summary: string; tags: string[]; fields: Record<string, unknown>; worldId: string; picture: string | null; pictureUrl: string | null };

/** An entry as the DM sees it, for prefill. */
export async function entryForRequest(entityId: string): Promise<EntryInfo | null> {
  const { supabase } = await requireUser();
  const { data: e } = await supabase.from("entities").select("id, type, name, summary, tags, fields, world_id").eq("id", entityId).maybeSingle();
  if (!e) return null;
  const picture = await portraitPath(supabase, entityId);
  const urls = await signMany(supabase, [picture]);
  return {
    id: e.id,
    type: e.type,
    name: e.name,
    summary: e.summary ?? "",
    tags: e.tags ?? [],
    fields: (e.fields ?? {}) as Record<string, unknown>,
    worldId: e.world_id,
    picture,
    pictureUrl: picture ? (urls.get(picture) ?? null) : null,
  };
}

/** One request with its DM-only parts and the brief as it reads now. */
export async function getModelRequest(id: string) {
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("model_requests").select("*").eq("id", id).maybeSingle();
  if (!row) return null;
  const [[req], { data: secret }, { data: world }, entry] = await Promise.all([
    withExtras(supabase, [row]),
    supabase.from("model_request_secrets").select("hidden, brief").eq("request_id", id).maybeSingle(),
    supabase.from("worlds").select("name").eq("id", row.world_id).maybeSingle(),
    row.entity_id ? entryForRequest(row.entity_id) : Promise.resolve(null),
  ]);
  const models = await signMany(supabase, row.model_asset_id ? [(await supabase.from("assets").select("path").eq("id", row.model_asset_id).maybeSingle()).data?.path] : []);
  const hidden = secret?.hidden ?? "";
  const brief = briefText({ req, hidden, worldName: world?.name ?? "", entry });
  return { req, hidden, brief, savedBrief: secret?.brief ?? "", entry, modelUrl: [...models.values()][0] ?? null };
}

export function briefText({ req, hidden, worldName, entry, forPlayer }: { req: Pick<ModelRequest, "name" | "kind" | "answers" | "author_name" | "status" | "world_id" | "entity_id" | "campaign_id">; hidden?: string; worldName?: string; entry: Pick<EntryInfo, "type" | "name" | "summary" | "fields" | "picture"> | null; forPlayer?: boolean }) {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://dm-tool-three.vercel.app";
  return buildBrief(
    {
      name: req.name,
      kind: req.kind as ModelKind,
      answers: req.answers,
      worldName,
      // The DM's own requests have no campaign: no "requested by" line.
      requestedBy: req.campaign_id ? req.author_name || undefined : undefined,
      approved: ["approved", "building", "done"].includes(req.status),
      hidden,
      context: entry ? entryContext(entry) : [],
      picture: entry?.picture ?? null,
      entryUrl: req.entity_id && !forPlayer ? `${site}/w/${req.world_id}/lore/${req.entity_id}` : undefined,
    },
    { forPlayer },
  );
}

/** The newest request for an entry and, when one is done, its model and render. DM view. */
export async function entityModel(entityId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("model_requests").select("*").eq("entity_id", entityId).order("created_at", { ascending: false }).limit(10);
  const rows = data ?? [];
  if (!rows.length) return { latest: null, done: null };
  const done = rows.find((r) => r.status === "done" && r.model_asset_id) ?? null;
  const open = rows.find((r) => !["done", "declined"].includes(r.status)) ?? null;
  let files: { modelUrl: string | null; renderUrl: string | null } | null = null;
  if (done) {
    const ids = [done.model_asset_id, done.render_asset_id].filter((x): x is string => !!x);
    const { data: as } = await supabase.from("assets").select("id, path").in("id", ids);
    const path = new Map((as ?? []).map((a) => [a.id, a.path]));
    const urls = await signMany(supabase, [...path.values()]);
    files = { modelUrl: urls.get(path.get(done.model_asset_id!) ?? "") ?? null, renderUrl: done.render_asset_id ? (urls.get(path.get(done.render_asset_id) ?? "") ?? null) : null };
  }
  return { latest: open ?? rows[0], done: done && files?.modelUrl ? { id: done.id, name: done.name, ...files } : null };
}

// ---- Players ---------------------------------------------------------------------------

/** My requests in this campaign. RLS returns only my own rows. */
export async function myModelRequests(campaignId: string): Promise<ModelRequest[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("model_requests").select("*").eq("campaign_id", campaignId).eq("author_id", user.id).limit(200);
  if (error) throw new Error(error.message);
  return withExtras(supabase, (data ?? []).sort(queueSort));
}

export async function myModelRequest(id: string) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("model_requests").select("*").eq("id", id).eq("author_id", user.id).maybeSingle();
  if (!data) return null;
  const [req] = await withExtras(supabase, [data]);
  return req;
}

/** A finished model a player may see for this entry, with signed files. Filtered by the server. */
export async function playerModel(campaignId: string, entityId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("player_models", { p_campaign: campaignId });
  const row = (data ?? []).find((r) => r.entity_id === entityId);
  if (!row) return null;
  const urls = await signMany(supabase, [row.model_path, row.render_path]);
  const modelUrl = urls.get(row.model_path) ?? null;
  return modelUrl ? { name: row.name, modelUrl, renderUrl: row.render_path ? (urls.get(row.render_path) ?? null) : null } : null;
}

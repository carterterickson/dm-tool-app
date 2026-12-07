"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import type { Json } from "@/lib/supabase/types";
import { cleanAnswers, KINDS, missingToSend, type ModelKind } from "./catalog";
import { briefText, entryForRequest } from "./data";

const uuid = z.uuid();
const kind = z.enum(KINDS.map((k) => k.value) as [ModelKind, ...ModelKind[]]);

function fail(message: string): never {
  throw new Error(message);
}


type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];
type ReqRow = { id: string; world_id: string; campaign_id: string | null; entity_id: string | null; name: string; kind: ModelKind; answers: Json; author_name: string; status: string };

/** Saves the brief as the Mac session will read it (DM-only table). */
async function storeBrief(supabase: Client, req: ReqRow) {
  const [{ data: secret }, { data: world }, entry] = await Promise.all([
    supabase.from("model_request_secrets").select("hidden").eq("request_id", req.id).maybeSingle(),
    supabase.from("worlds").select("name").eq("id", req.world_id).maybeSingle(),
    req.entity_id ? entryForRequest(req.entity_id) : Promise.resolve(null),
  ]);
  const brief = briefText({ req: { ...req, answers: cleanAnswers(req.answers, req.kind) } as Parameters<typeof briefText>[0]["req"], hidden: secret?.hidden ?? "", worldName: world?.name ?? "", entry });
  const { error } = await supabase.from("model_request_secrets").upsert({ request_id: req.id, world_id: req.world_id, hidden: secret?.hidden ?? "", brief });
  if (error) fail(error.message);
}

function refresh(worldId: string, campaignId?: string | null, entityId?: string | null) {
  revalidatePath(`/w/${worldId}/assets/models`);
  if (entityId) revalidatePath(`/w/${worldId}/lore/${entityId}`);
  if (campaignId) revalidatePath(`/play/${campaignId}/models`);
}

const saveInput = z.object({
  id: uuid.optional(),
  worldId: uuid,
  campaignId: uuid.optional(),
  entityId: uuid,
  kind,
  answers: z.record(z.string(), z.string().max(4000)),
  /** DM only. */
  hidden: z.string().max(4000).optional(),
  /** DM only: the DM's own request skips the approval step. */
  approve: z.boolean().optional(),
});

/**
 * Saves a request. The DM's request is approved-ready at once; a player's waits for the DM.
 * Players can only ask for entries they know: the database checks that (entry_known).
 */
export async function saveModelRequest(input: z.input<typeof saveInput>): Promise<{ id: string }> {
  const p = saveInput.parse(input);
  const answers = cleanAnswers(p.answers, p.kind);
  const missing = missingToSend(answers);
  if (missing) fail(missing);
  const { supabase } = await requireUser();
  const { data: ent } = await supabase.from("entities").select("name").eq("id", p.entityId).maybeSingle();
  // Players read entry names through their wiki; the request keeps the name it was made with.
  let name = ent?.name ?? "";
  if (!name && p.campaignId) {
    const { data: rows } = await supabase.rpc("player_wiki", { p_campaign: p.campaignId });
    name = rows?.find((r) => r.id === p.entityId)?.name ?? "";
  }
  if (!name) fail("That entry isn't in your wiki");
  const row = { world_id: p.worldId, campaign_id: p.campaignId ?? null, entity_id: p.entityId, name: name.slice(0, 200), kind: p.kind, answers: answers as Json };
  let id = p.id;
  if (id) {
    const { error } = await supabase.from("model_requests").update({ kind: row.kind, answers: row.answers, name: row.name }).eq("id", id);
    if (error) fail(error.message);
  } else {
    const { data, error } = await supabase.from("model_requests").insert(row).select("id").single();
    if (error) fail(error.message.includes("wiki") ? "You can only ask for things in your wiki" : error.message);
    id = data.id;
  }
  if (p.hidden !== undefined) {
    // Only the DM can write secrets (RLS); a player's call never sends `hidden`.
    const { error } = await supabase.from("model_request_secrets").upsert({ request_id: id, world_id: p.worldId, hidden: p.hidden.trim() });
    if (error) fail(error.message);
  }
  if (p.approve) await decideModelRequest({ id, verdict: "approved" });
  else if (p.hidden !== undefined) {
    // The DM edited an approved request: keep the saved brief in step.
    const { data: now } = await supabase.from("model_requests").select("*").eq("id", id).maybeSingle();
    if (now && ["approved", "building"].includes(now.status)) await storeBrief(supabase, now);
  }
  refresh(p.worldId, p.campaignId, p.entityId);
  return { id };
}

const decideInput = z.object({
  id: uuid,
  verdict: z.enum(["approved", "changes", "declined"]),
  note: z.string().trim().max(2000).default(""),
});

/** The DM approves (the brief is saved and the request joins the build list), asks for changes, or declines. */
export async function decideModelRequest(input: z.input<typeof decideInput>) {
  const p = decideInput.parse(input);
  const { supabase } = await requireUser();
  const { data: req } = await supabase.from("model_requests").select("*").eq("id", p.id).maybeSingle();
  if (!req) fail("Request not found");
  const patch: { status: typeof p.verdict; dm_note: string; decided_at: string; build_order?: number } = { status: p.verdict, dm_note: p.note, decided_at: new Date().toISOString() };
  if (p.verdict === "approved") {
    const { data: last } = await supabase.from("model_requests").select("build_order").eq("world_id", req.world_id).not("build_order", "is", null).order("build_order", { ascending: false }).limit(1).maybeSingle();
    patch.build_order = req.build_order ?? (last?.build_order ?? 0) + 1;
    await storeBrief(supabase, { ...req, status: "approved" });
  }
  const { error } = await supabase.from("model_requests").update(patch).eq("id", p.id);
  if (error) fail(error.message);
  refresh(req.world_id, req.campaign_id, req.entity_id);
}

/** Building ↔ ready to build, by the DM. */
export async function setModelBuilding(input: { id: string; building: boolean }) {
  const id = uuid.parse(input.id);
  const { supabase } = await requireUser();
  const { data: req, error } = await supabase
    .from("model_requests")
    .update({ status: input.building ? "building" : "approved" })
    .eq("id", id)
    .in("status", ["approved", "building"])
    .select("world_id, campaign_id, entity_id")
    .maybeSingle();
  if (error) fail(error.message);
  if (req) refresh(req.world_id, req.campaign_id, req.entity_id);
}

/** Moves a request one place up or down the build list. */
export async function moveModelRequest(input: { id: string; dir: -1 | 1 }) {
  const id = uuid.parse(input.id);
  const { supabase } = await requireUser();
  const { data: req } = await supabase.from("model_requests").select("world_id, build_order").eq("id", id).maybeSingle();
  if (!req || req.build_order == null) return;
  const { data: list } = await supabase.from("model_requests").select("id, build_order").eq("world_id", req.world_id).in("status", ["approved", "building"]).not("build_order", "is", null).order("build_order");
  const rows = list ?? [];
  const i = rows.findIndex((r) => r.id === id);
  const j = i + input.dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  const a = rows[i];
  const b = rows[j];
  await supabase.from("model_requests").update({ build_order: b.build_order }).eq("id", a.id);
  await supabase.from("model_requests").update({ build_order: a.build_order }).eq("id", b.id);
  revalidatePath(`/w/${req.world_id}/assets/models`);
}

/**
 * The finished model is in: links the uploaded .glb (and render) to the entry, marks it done.
 * The browser uploaded both files as assets first (Storage takes them directly).
 */
export async function attachModel(input: { id: string; modelAssetId: string; renderAssetId?: string | null }) {
  const id = uuid.parse(input.id);
  const modelAssetId = uuid.parse(input.modelAssetId);
  const renderAssetId = input.renderAssetId ? uuid.parse(input.renderAssetId) : null;
  const { supabase } = await requireUser();
  const { data: req } = await supabase.from("model_requests").select("world_id, campaign_id, entity_id, name").eq("id", id).maybeSingle();
  if (!req) fail("Request not found");
  if (req.entity_id) {
    const links = [{ asset_id: modelAssetId, entity_id: req.entity_id, world_id: req.world_id, role: "other" as const }];
    if (renderAssetId) links.push({ asset_id: renderAssetId, entity_id: req.entity_id, world_id: req.world_id, role: "other" as const });
    const { error: le } = await supabase.from("asset_links").upsert(links, { ignoreDuplicates: true });
    if (le) fail(le.message);
  }
  await supabase.from("assets").update({ tags: ["3d", "model"], folder: "3D models" }).eq("id", modelAssetId);
  if (renderAssetId) await supabase.from("assets").update({ tags: ["3d", "render"], folder: "3D models" }).eq("id", renderAssetId);
  const { error } = await supabase
    .from("model_requests")
    .update({ status: "done", model_asset_id: modelAssetId, render_asset_id: renderAssetId, done_at: new Date().toISOString() })
    .eq("id", id);
  if (error) fail(error.message);
  refresh(req.world_id, req.campaign_id, req.entity_id);
}

/** Withdraws a request: the DM any time, a player while it still waits. */
export async function deleteModelRequest(input: { id: string }) {
  const id = uuid.parse(input.id);
  const { supabase } = await requireUser();
  const { data: req } = await supabase.from("model_requests").select("world_id, campaign_id, entity_id").eq("id", id).maybeSingle();
  if (!req) return;
  const { error } = await supabase.from("model_requests").delete().eq("id", id);
  if (error) fail(error.message);
  refresh(req.world_id, req.campaign_id, req.entity_id);
}

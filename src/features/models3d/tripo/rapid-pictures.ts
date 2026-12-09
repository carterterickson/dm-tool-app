import "server-only";
import type { requireUser } from "@/features/worlds/data";
import type { ModelGenerationRow } from "@/lib/supabase/types-models";
import { kindForEntry, type ModelKind } from "../catalog";
import { rapidService } from "./config";
import { tripoSession } from "./mcp";
import { accessToken } from "./oauth";
import { find, findNumber, findString, taskState } from "./parse";
import { download, fieldNames, saveAsset, sniffImage } from "./run";

// Pictures from Rapid Assets (Carter, Dec 9): made from a picture request, or brought in from
// pictures already made on rapidassets.ai. Each lands in Assets and on its entry: as the entry's
// picture when it has none (or only sample art), otherwise as another picture to switch to.

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

export const RAPID_PICTURE_PROJECT = "DM Tool";
const ASSET_TYPE: Record<ModelKind, string> = { character: "character", creature: "character", building: "building", place: "environment", artifact: "prop" };

export const rapidSession = async (supabase: Client, userId: string) => {
  const svc = rapidService();
  return tripoSession(await accessToken(supabase, userId, svc), svc.mcp, svc.label);
};

/** The first picture link in a Rapid answer (an image job's file, or its preview). */
export function pictureUrl(o: unknown): string | null {
  const direct = findString(o, "url", "image_url", "download_url", "signed_url", "file_url");
  if (direct && /^https?:/.test(direct)) return direct;
  for (const key of ["urls", "images", "image_urls", "outputs", "files"]) {
    const v = find(o, key);
    if (Array.isArray(v)) {
      for (const x of v) {
        if (typeof x === "string" && /^https?:/.test(x)) return x;
        const u = findString(x, "url", "image_url", "download_url");
        if (u && /^https?:/.test(u)) return u;
      }
    }
  }
  const preview = findString(o, "preview_url", "thumbnail_url", "preview", "thumbnail");
  return preview && /^https?:/.test(preview) ? preview : null;
}

/** Puts a picture on its entry: the entry's picture when it has none or only sample art, else another option. */
export async function placePicture(supabase: Client, entityId: string, worldId: string, assetId: string): Promise<"portrait" | "option"> {
  const { data: link } = await supabase.from("asset_links").select("asset_id").eq("entity_id", entityId).eq("role", "portrait").limit(1).maybeSingle();
  const { data: current } = link ? await supabase.from("assets").select("tags").eq("id", link.asset_id).maybeSingle() : { data: null };
  const empty = !link || !current || (current.tags ?? []).includes("sample");
  if (empty) {
    await supabase.from("asset_links").delete().eq("entity_id", entityId).eq("role", "portrait");
    const { error } = await supabase.from("asset_links").upsert({ asset_id: assetId, entity_id: entityId, world_id: worldId, role: "portrait" });
    if (error) throw new Error(error.message);
    return "portrait";
  }
  const { error } = await supabase.from("asset_links").upsert({ asset_id: assetId, entity_id: entityId, world_id: worldId, role: "other" }, { ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return "option";
}

/** Saves a finished picture to Assets, places it on the entry, and closes the request. */
/** Rapid Assets sends big PNGs (often over 10 MB). Accept up to this, then shrink before saving. */
const MAX_RAPID_DOWNLOAD = 40 * 1024 ** 2;
const MAX_SAVED_PICTURE = 10 * 1024 ** 2;

/** Shrinks a picture to at most 2048 px on its long side as WebP, so it fits Assets and loads fast. */
export async function shrinkPicture(bytes: Buffer): Promise<Buffer> {
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(bytes, { limitInputPixels: 100_000_000 }).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
  } catch (e) {
    console.warn(`[rapid] shrink failed: ${e instanceof Error ? e.message : e}`);
    if (bytes.length <= MAX_SAVED_PICTURE) return bytes;
    throw new Error("The picture from Rapid Assets is too big to keep.");
  }
}

async function fetchPicture(url: string): Promise<Buffer> {
  const bytes = await download(url, MAX_RAPID_DOWNLOAD);
  if (bytes === "too-big") throw new Error("The picture from Rapid Assets is over 40 MB, too big to bring in.");
  if (!bytes) throw new Error("The picture couldn't be downloaded from Rapid Assets.");
  return shrinkPicture(bytes);
}

async function keepPicture(supabase: Client, gen: ModelGenerationRow, bytes: Buffer, credits: number | null): Promise<ModelGenerationRow> {
  const { data: req } = await supabase.from("model_requests").select("id, world_id, entity_id, name").eq("id", gen.request_id).single();
  if (!req) throw new Error("Request not found");
  const assetId = await saveAsset(supabase, req.world_id, `${req.name} (Rapid Assets)`, bytes, sniffImage(bytes), null, ["ai", "rapid-assets", "full body"], "Rapid Assets", "Pictures");
  if (req.entity_id) await placePicture(supabase, req.entity_id, req.world_id, assetId);
  const end = new Date().toISOString();
  await supabase.from("model_requests").update({ status: "done", render_asset_id: assetId, done_at: end }).eq("id", req.id);
  const { data } = await supabase.from("model_generations").update({ status: "done", progress: 100, render_asset_id: assetId, credits_used: credits ?? gen.credits_estimate, finished_at: end }).eq("id", gen.id).select("*").single();
  return data ?? gen;
}

/** Sends a logged picture try to Rapid Assets. A failure is written to the log, never thrown. */
export async function sendRapidPicture(supabase: Client, userId: string, gen: ModelGenerationRow): Promise<ModelGenerationRow> {
  try {
    const { data: req } = await supabase.from("model_requests").select("id, status, kind").eq("id", gen.request_id).single();
    if (!req) throw new Error("Request not found");
    const s = await rapidSession(supabase, userId);
    const out = await s.call("generate_image", {
      prompt: gen.prompt,
      aspect_ratio: req.kind === "place" ? "16:9" : "3:4",
      model: "auto",
      asset_type: ASSET_TYPE[req.kind as ModelKind] ?? "prop",
      apply_style_spec: false,
      project_name: RAPID_PICTURE_PROJECT,
      wait_seconds: 0,
    });
    const jobId = findString(out, "job_id", "id");
    if (!jobId) throw new Error("Rapid Assets didn't return a job id.");
    const { data: saved } = await supabase.from("model_generations").update({ task_id: jobId, status: "queued" }).eq("id", gen.id).select("*").single();
    if (req.status === "approved") await supabase.from("model_requests").update({ status: "building" }).eq("id", req.id);
    return saved ?? gen;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Rapid Assets didn't take it.";
    const { data: failed } = await supabase.from("model_generations").update({ status: "failed", error: msg.slice(0, 2000), credits_used: 0, finished_at: new Date().toISOString() }).eq("id", gen.id).select("*").single();
    return failed ?? { ...gen, status: "failed", error: msg };
  }
}

/** Asks Rapid Assets once how a picture is going; keeps it when it's finished. */
export async function checkRapidPicture(supabase: Client, userId: string, gen: ModelGenerationRow): Promise<ModelGenerationRow> {
  if (!["queued", "running"].includes(gen.status) || !gen.task_id) return gen;
  const s = await rapidSession(supabase, userId);
  const job = await s.call("get_job_status", { job_id: gen.task_id, wait_seconds: 0 });
  const state = taskState(findString(job, "status", "state"));
  const credits = findNumber(job, "credits_charged", "charged", "credits_used", "cost_credits");
  if (state === "pending" || state === "running") {
    const { data } = await supabase.from("model_generations").update({ status: state === "running" ? "running" : "queued" }).eq("id", gen.id).select("*").single();
    return data ?? gen;
  }
  const end = new Date().toISOString();
  if (state !== "done") {
    const why = findString(job, "error_message", "error", "message") ?? "Rapid Assets couldn't make this one.";
    const { data } = await supabase.from("model_generations").update({ status: state, error: why.slice(0, 2000), credits_used: credits ?? 0, finished_at: end }).eq("id", gen.id).select("*").single();
    return data ?? gen;
  }
  const { data: claimed } = await supabase.from("model_generations").update({ status: "saving", progress: 100 }).eq("id", gen.id).in("status", ["queued", "running"]).select("id");
  if (!claimed?.length) return gen;
  try {
    const links = await s.call("get_download_links", { job_id: gen.task_id });
    const url = pictureUrl(links) ?? pictureUrl(job);
    if (!url) {
      console.info(`[rapid] no picture link; fields: ${fieldNames(links)}`);
      throw new Error("Rapid Assets finished but gave no picture link.");
    }
    const bytes = await fetchPicture(url);
    return await keepPicture(supabase, gen, bytes, credits);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Saving the picture failed.";
    const { data } = await supabase.from("model_generations").update({ status: "failed", error: msg.slice(0, 2000), credits_used: credits ?? gen.credits_estimate, finished_at: end }).eq("id", gen.id).select("*").single();
    return data ?? gen;
  }
}

export type RapidPicture = { jobId: string; project: string; prompt: string; createdAt: string | null; url: string | null };

/** The DM's latest pictures on rapidassets.ai, across their projects (all free calls). */
export async function rapidLibrary(supabase: Client, userId: string, limit = 24): Promise<RapidPicture[]> {
  const s = await rapidSession(supabase, userId);
  const listed = await s.call("list_projects", { limit: 20 });
  const projects = (find(listed, "projects") as unknown[] | undefined) ?? (Array.isArray(listed) ? listed : []);
  const out: RapidPicture[] = [];
  for (const p of projects.slice(0, 10)) {
    const id = findString(p, "id", "project_id");
    const name = findString(p, "name") ?? "Project";
    if (!id) continue;
    const page = await s.call("list_generations", { project: id, kind: "image", limit: Math.min(limit, 50) }).catch(() => null);
    const items = (find(page, "items") as unknown[] | undefined) ?? (find(page, "generations") as unknown[] | undefined) ?? [];
    for (const it of items) {
      const jobId = findString(it, "job_id", "id");
      if (!jobId || findString(it, "status") === "failed") continue;
      out.push({ jobId, project: name, prompt: (findString(it, "prompt") ?? "").slice(0, 300), createdAt: findString(it, "created_at", "createdAt"), url: pictureUrl(it) });
    }
  }
  out.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const top = out.slice(0, limit);
  // Pictures listed without a link get one (free) so the DM can see them.
  for (const p of top.filter((x) => !x.url).slice(0, 12)) p.url = pictureUrl(await s.call("get_download_links", { job_id: p.jobId }).catch(() => null));
  if (!out.length) console.info(`[rapid] library empty; projects answer fields: ${fieldNames(listed)}`);
  return top;
}

/**
 * Brings one picture already made on rapidassets.ai into the world: Assets, the entry (when
 * given) and the log, as a done picture request. The same picture twice reuses the first copy.
 */
export async function importRapidPicture(supabase: Client, userId: string, input: { worldId: string; entityId: string | null; jobId: string; prompt?: string }): Promise<{ assetId: string; placed: "portrait" | "option" | null }> {
  const { data: entity } = input.entityId ? await supabase.from("entities").select("id, name, type, tags, world_id").eq("id", input.entityId).maybeSingle() : { data: null };
  if (input.entityId && (!entity || entity.world_id !== input.worldId)) throw new Error("Entry not found");
  const { data: had } = await supabase.from("model_generations").select("render_asset_id").eq("task_id", input.jobId).eq("world_id", input.worldId).maybeSingle();
  if (had?.render_asset_id) {
    const placed = entity ? await placePicture(supabase, entity.id, input.worldId, had.render_asset_id) : null;
    return { assetId: had.render_asset_id, placed };
  }
  const s = await rapidSession(supabase, userId);
  const url = pictureUrl(await s.call("get_download_links", { job_id: input.jobId }));
  if (!url) throw new Error("Rapid Assets gave no link for that picture.");
  const bytes = await fetchPicture(url);
  const name = entity?.name ?? "Rapid Assets picture";
  const { data: req, error } = await supabase
    .from("model_requests")
    .insert({ world_id: input.worldId, entity_id: entity?.id ?? null, name, kind: entity ? kindForEntry(entity.type, entity.name, entity.tags ?? []) : "artifact", medium: "picture", status: "approved", answers: { oneline: (input.prompt ?? "").slice(0, 500) } })
    .select("id")
    .single();
  if (error || !req) throw new Error(error?.message.includes("row-level security") ? "Only the DM can do that." : (error?.message ?? "Couldn't log it."));
  const { data: gen, error: ge } = await supabase
    .from("model_generations")
    .insert({ request_id: req.id, world_id: input.worldId, provider: "rapid", preset: "picture", model_version: "rapid-picture", source: "import", prompt: (input.prompt || "Brought in from rapidassets.ai").slice(0, 2000), credits_estimate: 0, task_id: input.jobId, status: "saving" })
    .select("*")
    .single();
  if (ge || !gen) throw new Error(ge?.message ?? "Couldn't log it.");
  const done = await keepPicture(supabase, gen, bytes, 0);
  const placed = entity ? ((await supabase.from("asset_links").select("role").eq("entity_id", entity.id).eq("asset_id", done.render_asset_id!).maybeSingle()).data?.role === "portrait" ? "portrait" : "option") : null;
  return { assetId: done.render_asset_id!, placed };
}

import "server-only";
import type { requireUser } from "@/features/worlds/data";
import type { ModelGenerationRow } from "@/lib/supabase/types-models";
import { linkModel } from "../attach";
import { cleanAnswers, type ModelKind } from "../catalog";
import { TRIPO_PRESETS, tripoPrompt, TRIPO_PROMPT_MAX, type TripoPreset } from "../tripo-prompt";
import { tripoSession } from "./mcp";
import { tripoPicture, type TripoPicture } from "./picture";
import { accessToken } from "./oauth";
import { find, findNumber, findString, modelIds, taskState, uploadHeaders } from "./parse";
import { getFromTripo, putToTripo } from "./transfer";
import { checkRapid, sendRapid } from "./rapid";
import { checkRapidPicture, sendRapidPicture } from "./rapid-pictures";
import { picturePromptFor } from "./picture-prompt";
import { loreLooksFor } from "../lore-looks";
import { PICTURE_PRESET, RAPID_PRESETS, type AnyPreset, type RapidPreset, type Service } from "../services";

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** The web copy cap for every 3D model in the app (Supabase free storage is 1 GB in all). */
export const MAX_MODEL_BYTES = 15 * 1024 ** 2;
const MAX_PICTURE_BYTES = 10 * 1024 ** 2;

/** Triangle budget per detail level, so a .glb stays under the web cap (Tripo's H3.5 default is 2,000,000). */
export const FACES: Record<string, number> = { table: 50_000, high: 150_000, hero: 300_000 };

/** What happens when a model comes back (Carter's pick, "When a model comes back"). */
export type ResultRule = "use" | "pick" | "first";
export const RESULT_RULE: ResultRule = "first";

export type StartInput = {
  requestId: string;
  /** Which service builds it. Tripo when left out. */
  service?: Service;
  preset: AnyPreset;
  source: "image" | "text";
  /** The DM's own wording; the written prompt when left out. */
  prompt?: string;
  includeHidden?: boolean;
};

const ACTIVE = ["sending", "queued", "running", "saving"] as const;

/** Logs a try as "waiting to send". Checks the request and works out the prompt. */
export async function queueGeneration(supabase: Client, input: StartInput): Promise<ModelGenerationRow> {
  const { data: req } = await supabase.from("model_requests").select("*").eq("id", input.requestId).maybeSingle();
  if (!req) throw new Error("Request not found");
  if (!["approved", "building", "done"].includes(req.status)) throw new Error(`Approve “${req.name}” first.`);
  // Only the DM can read the secrets row (RLS); for anyone else the insert below fails too.
  const { data: secret } = await supabase.from("model_request_secrets").select("hidden").eq("request_id", req.id).maybeSingle();
  const { count } = await supabase.from("model_generations").select("id", { count: "exact", head: true }).eq("request_id", req.id).in("status", [...ACTIVE]);
  if (count) throw new Error(`A model for “${req.name}” is already being made.`);
  const answers = cleanAnswers(req.answers, req.kind as ModelKind);
  if (req.medium === "picture") {
    // A picture: Rapid Assets, words only, condensed to 2,000 characters when longer.
    const prompt = input.prompt?.trim() ? input.prompt.trim().slice(0, 2000) : (await picturePromptFor(req.kind as ModelKind, answers, secret?.hidden, input.includeHidden, req.world_id)).prompt;
    const { data: gen, error } = await supabase
      .from("model_generations")
      .insert({ request_id: req.id, world_id: req.world_id, provider: "rapid", preset: "picture", model_version: "rapid-picture", source: "text", prompt, credits_estimate: PICTURE_PRESET.credits })
      .select("*")
      .single();
    if (error) throw new Error(error.message.includes("row-level security") ? "Only the DM can do that." : error.message);
    return gen;
  }
  const looks = input.prompt?.trim() ? undefined : await loreLooksFor(req.world_id, req.kind as ModelKind, answers);
  const written = tripoPrompt({ kind: req.kind as ModelKind, answers, hidden: secret?.hidden, includeHidden: input.includeHidden, looks });
  const prompt = (input.prompt?.trim() || written.prompt).slice(0, TRIPO_PROMPT_MAX);
  const hasPicture = input.source === "image" && !!(await tripoPicture(supabase, req, answers));
  const rapid = input.service === "rapid";
  if (rapid !== (input.preset in RAPID_PRESETS)) throw new Error("That quality isn't offered there.");
  if (rapid && RAPID_PRESETS[input.preset as RapidPreset].needsPicture && !hasPicture) throw new Error("High quality needs the picture. Paint one first, or pick Standard.");
  const preset = rapid ? { model: `rapid-${input.preset}`, credits: RAPID_PRESETS[input.preset as RapidPreset].credits } : TRIPO_PRESETS[input.preset as TripoPreset];
  const { data: gen, error } = await supabase
    .from("model_generations")
    .insert({ request_id: req.id, world_id: req.world_id, provider: rapid ? "rapid" : "studio", preset: input.preset, model_version: preset.model, source: hasPicture ? "image" : "text", prompt, negative: written.negative, credits_estimate: preset.credits })
    .select("*")
    .single();
  if (error) throw new Error(error.message.includes("row-level security") ? "Only the DM can do that." : error.message);
  return gen;
}

/** Sends a logged try to Tripo. A failure is written to the log, never thrown. */
export async function sendGeneration(supabase: Client, userId: string, gen: ModelGenerationRow): Promise<ModelGenerationRow> {
  if (gen.preset === "picture") return sendRapidPicture(supabase, userId, gen);
  if (gen.provider === "rapid") return sendRapid(supabase, userId, gen);
  try {
    const { data: req } = await supabase.from("model_requests").select("id, status, entity_id, answers, kind").eq("id", gen.request_id).single();
    if (!req) throw new Error("Request not found");
    const answers = cleanAnswers(req.answers, req.kind as ModelKind);
    const preset = TRIPO_PRESETS[gen.preset as TripoPreset];
    // The concept picture first, then the entry's own portrait, then a reference picture (picture.ts).
    const chosen = gen.source === "image" ? await tripoPicture(supabase, req, answers) : null;
    const picture = chosen ? await loadPicture(supabase, chosen) : null;
    if (gen.source === "image" && !picture) throw new Error("The picture for Tripo is gone or too big. Paint or pick another, or use words.");
    const s = await tripoSession(await accessToken(supabase, userId));
    const common: Record<string, unknown> = {
      family: "hd",
      model_version: gen.model_version,
      texture: true,
      pbr: preset.pbr,
      texture_quality: preset.texture === "4k" ? "detailed" : "standard",
      geometry_quality: preset.detailed ? "detailed" : "standard",
      face_limit: FACES[answers.level ?? "high"] ?? FACES.high,
      // Same key on a resend = the same Tripo task, never a second charge.
      idempotency_key: gen.id,
    };
    let out: Record<string, unknown>;
    if (picture) {
      const grant = await s.call("tripo_create_image_upload_grant", { content_type: picture.type, size_bytes: picture.bytes.length });
      const uploadUrl = findString(grant, "upload_url");
      const key = findString(grant, "object_key");
      if (!uploadUrl || !key) throw new Error("Tripo didn't give an upload slot for the picture.");
      const put = await putToTripo(uploadUrl, uploadHeaders(find(grant, "required_headers"), picture.type), picture.bytes);
      if (!put.ok) throw new Error(`Tripo's storage turned the picture down (${put.status || "no answer"})${put.why ? `: ${put.why}` : "."}`);
      out = await s.call("tripo_image_to_model", { ...common, image_key: key });
    } else {
      out = await s.call("tripo_text_to_model", { ...common, prompt_text: gen.prompt, ...(gen.negative ? { negative_prompt_text: gen.negative } : {}) });
    }
    const taskId = findString(out, "task_id");
    if (!taskId) throw new Error("Tripo didn't return a task id.");
    const { data: saved } = await supabase.from("model_generations").update({ task_id: taskId, status: "queued" }).eq("id", gen.id).select("*").single();
    if (req.status === "approved") await supabase.from("model_requests").update({ status: "building" }).eq("id", req.id);
    return saved ?? gen;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Tripo didn't take it.";
    const { data: failed } = await supabase.from("model_generations").update({ status: "failed", error: msg.slice(0, 2000), credits_used: 0, finished_at: new Date().toISOString() }).eq("id", gen.id).select("*").single();
    return failed ?? { ...gen, status: "failed", error: msg };
  }
}

export async function loadPicture(supabase: Client, p: TripoPicture): Promise<{ bytes: Buffer; type: string } | null> {
  const { data: blob } = await supabase.storage.from("assets").download(p.path);
  if (!blob || blob.size > MAX_PICTURE_BYTES) return null;
  const bytes = Buffer.from(await blob.arrayBuffer());
  return { bytes, type: sniffImage(bytes) };
}

export async function download(url: string, max: number): Promise<Buffer | "too-big" | null> {
  const got = await getFromTripo(url, max);
  if (got.ok) return got.body;
  return got.tooBig ? "too-big" : null;
}

/** Asks Tripo once how a try is going; saves the model when it's finished. Safe to call often. */
export async function checkGeneration(supabase: Client, userId: string, id: string): Promise<ModelGenerationRow> {
  const { data: gen } = await supabase.from("model_generations").select("*").eq("id", id).maybeSingle();
  if (!gen) throw new Error("Not found");
  if (gen.preset === "picture") return checkRapidPicture(supabase, userId, gen);
  if (gen.provider === "rapid") return checkRapid(supabase, userId, gen);
  if (!["queued", "running"].includes(gen.status) || !gen.task_id) return gen;
  const s = await tripoSession(await accessToken(supabase, userId));
  const task = await s.call("tripo_get_model_task", { task_id: gen.task_id });
  const state = taskState(findString(task, "status", "state"));
  const progress = Math.max(0, Math.min(100, Math.round(findNumber(task, "progress") ?? gen.progress)));
  const credits = findNumber(task, "credits_consumed", "consumed_credits", "credits_used", "credits", "cost_credits");
  if (state === "pending" || state === "running") {
    const { data } = await supabase.from("model_generations").update({ status: state === "running" ? "running" : "queued", progress }).eq("id", id).select("*").single();
    return data ?? gen;
  }
  const end = new Date().toISOString();
  if (state !== "done") {
    const why = findString(task, "error_message", "message", "error") ?? (state === "expired" ? "Tripo's result expired before it was saved." : "Tripo couldn't make this one.");
    const { data } = await supabase.from("model_generations").update({ status: state, error: why.slice(0, 2000), credits_used: 0, finished_at: end }).eq("id", id).select("*").single();
    return data ?? gen;
  }
  // Claim the save so two open tabs don't both download it.
  const { data: claimed } = await supabase.from("model_generations").update({ status: "saving", progress: 100 }).eq("id", id).in("status", ["queued", "running"]).select("id");
  if (!claimed?.length) return gen;
  try {
    const modelId = modelIds(task)[0];
    if (!modelId) throw new Error("Tripo finished but sent no model.");
    const asset = await s.call("tripo_get_model_asset", { model_id: modelId });
    const modelUrl = findString(asset, "model_url", "download_url");
    if (!modelUrl) throw new Error("Tripo finished but gave no download link.");
    const glb = await download(modelUrl, MAX_MODEL_BYTES);
    if (glb === "too-big") throw new Error("The model is over 15 MB. Try Good or Draft, or a lower detail level on the request.");
    if (!glb) throw new Error("The model couldn't be downloaded from Tripo.");
    const { data: req } = await supabase.from("model_requests").select("id, world_id, name, model_asset_id, status").eq("id", gen.request_id).single();
    if (!req) throw new Error("Request not found");
    const modelAssetId = await saveAsset(supabase, req.world_id, `${req.name} (Tripo ${gen.preset}).glb`, glb, "model/gltf-binary", "glb", ["3d", "model", "tripo"]);
    let renderAssetId: string | null = null;
    const previewUrl =
      findString(asset, "rendered_image_url", "preview_url", "thumbnail_url", "cover_url", "render_url", "preview_image_url", "image_url") ?? findString(task, "rendered_image_url", "preview_url", "thumbnail_url", "render_url");
    // Field names only (no links), so a missing picture can be matched to Tripo's answer later.
    if (!previewUrl) console.info(`[tripo] no picture in the model answer; fields: ${fieldNames(asset)} | task: ${fieldNames(task)}`);
    if (previewUrl) {
      const pic = await download(previewUrl, 5 * 1024 ** 2).catch(() => null);
      if (pic && pic !== "too-big") renderAssetId = await saveAsset(supabase, req.world_id, `${req.name} (Tripo render).webp`, pic, sniffImage(pic), null, ["3d", "render", "tripo"]).catch(() => null);
    }
    const { data } = await supabase.from("model_generations").update({ status: "done", progress: 100, model_asset_id: modelAssetId, render_asset_id: renderAssetId, credits_used: credits ?? gen.credits_estimate, finished_at: end }).eq("id", id).select("*").single();
    const use = RESULT_RULE === "use" || (RESULT_RULE === "first" && (!req.model_asset_id || req.status !== "done"));
    if (use) await linkModel(supabase, req.id, modelAssetId, renderAssetId);
    return data ?? gen;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Saving the model failed.";
    // Tripo charged for a finished task even if saving failed here; keep its cost in the log.
    const { data } = await supabase.from("model_generations").update({ status: "failed", error: msg.slice(0, 2000), credits_used: credits ?? gen.credits_estimate, finished_at: end }).eq("id", id).select("*").single();
    return data ?? gen;
  }
}

export function sniffImage(b: Buffer): string {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return "image/png";
}

export async function saveAsset(supabase: Client, worldId: string, name: string, bytes: Buffer, mime: string, ext: string | null, tags: string[], source = "Tripo", folder = "3D models"): Promise<string> {
  const id = crypto.randomUUID();
  const e = ext ?? mime.split("/")[1].replace("jpeg", "jpg");
  const path = `${worldId}/${id}.${e}`;
  const up = await supabase.storage.from("assets").upload(path, bytes, { contentType: mime, upsert: false });
  if (up.error) throw new Error(up.error.message);
  const { error } = await supabase.from("assets").insert({ id, world_id: worldId, kind: mime.startsWith("image/") ? "image" : "other", name: name.slice(0, 200), path, mime, bytes: bytes.length, tags, folder, source });
  if (error) throw new Error(error.message);
  return id;
}

/** "Use this one": makes an earlier or later try the request's model. */
export async function chooseGeneration(supabase: Client, id: string) {
  const { data: gen } = await supabase.from("model_generations").select("request_id, model_asset_id, render_asset_id, status").eq("id", id).maybeSingle();
  if (!gen?.model_asset_id || gen.status !== "done") throw new Error("That try has no model to use.");
  return linkModel(supabase, gen.request_id, gen.model_asset_id, gen.render_asset_id);
}

/** Credits used across this DM's tries since the 1st of the month, for one service (each bills the account, not the world). */
export async function creditsThisMonth(supabase: Client, userId: string, service: Service = "tripo"): Promise<number> {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { data } = await supabase.from("model_generations").select("credits_used, credits_estimate, status").eq("created_by", userId).gte("created_at", start.toISOString()).in("provider", service === "rapid" ? ["rapid"] : ["studio", "api"]).limit(2000);
  return (data ?? []).reduce((n, g) => n + Number(g.credits_used ?? (["failed", "cancelled", "expired"].includes(g.status) ? 0 : g.credits_estimate)), 0);
}

/**
 * One poll for a world: checks tries Tripo is working on, then sends the next waiting one when
 * nothing of this DM's is with Tripo (a batch goes one at a time, so it never hits plan limits).
 */
export async function pollWorld(supabase: Client, userId: string, worldId: string) {
  const { data: open } = await supabase.from("model_generations").select("*").eq("world_id", worldId).in("status", [...ACTIVE]).order("created_at").limit(50);
  const rows = open ?? [];
  for (const g of rows.filter((r) => r.status === "queued" || r.status === "running").slice(0, 3)) {
    try {
      await checkGeneration(supabase, userId, g.id);
    } catch (e) {
      // A passing network error: try again on the next poll. A lost sign-in stops the poll.
      if (e instanceof Error && /Connect (Tripo|Rapid Assets)/.test(e.message)) throw e;
    }
  }
  // Each service takes one of this DM's tries at a time.
  const groups: ModelGenerationRow["provider"][][] = [["studio", "api"], ["rapid"]];
  for (const providers of groups) {
    const { count: busy } = await supabase.from("model_generations").select("id", { count: "exact", head: true }).eq("created_by", userId).in("provider", providers).in("status", ["queued", "running", "saving"]);
    if (busy) continue;
    // A Tripo resend reuses the try's key, so Tripo returns the same task.
    const { data: next } = await supabase.from("model_generations").select("*").eq("world_id", worldId).in("provider", providers).eq("status", "sending").order("created_at").limit(1).maybeSingle();
    if (next) await sendGeneration(supabase, userId, next);
  }
  const { data: after } = await supabase.from("model_generations").select("*").eq("world_id", worldId).in("status", [...ACTIVE]).order("created_at");
  return after ?? [];
}

/** Dotted field names of an answer, two levels deep, for the server log. Never values. */
export function fieldNames(o: unknown, prefix = "", depth = 0): string {
  if (!o || typeof o !== "object" || Array.isArray(o) || depth > 1) return "";
  return Object.entries(o as Record<string, unknown>)
    .map(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) && depth < 1 ? fieldNames(v, `${prefix}${k}.`, depth + 1) : `${prefix}${k}`))
    .join(", ")
    .slice(0, 800);
}

import "server-only";
import type { requireUser } from "@/features/worlds/data";
import type { ModelGenerationRow } from "@/lib/supabase/types-models";
import { linkModel } from "../attach";
import { cleanAnswers, type ModelKind } from "../catalog";
import { rapidService } from "./config";
import { tripoSession } from "./mcp";
import { accessToken } from "./oauth";
import { findNumber, findString, taskState } from "./parse";
import { tripoPicture } from "./picture";
import { download, fieldNames, loadPicture, MAX_MODEL_BYTES, RESULT_RULE, saveAsset, sniffImage, FACES } from "./run";

// Rapid Assets (rapidassets.ai) as a second 3D service. Same log, same one-at-a-time poll as
// Tripo; only the calls differ. Rapid's generate_3d_model reads the words AND the picture together,
// so the brief is never dropped. Tool names and fields from Rapid's published tool list
// (@imagination-ai/rapid-assets-mcp 0.1.0, dist/tool-snapshot.json).

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** One Rapid Assets project holds every model the app makes (Starter allows 10 projects). */
export const RAPID_PROJECT = "DM Tool";

const ASSET_TYPE: Record<ModelKind, string> = { character: "character", creature: "character", building: "building", place: "environment", artifact: "prop" };

const session = async (supabase: Client, userId: string) => {
  const svc = rapidService();
  return tripoSession(await accessToken(supabase, userId, svc), svc.mcp, svc.label);
};

/** Sends a logged try to Rapid Assets. A failure is written to the log, never thrown. */
export async function sendRapid(supabase: Client, userId: string, gen: ModelGenerationRow): Promise<ModelGenerationRow> {
  try {
    const { data: req } = await supabase.from("model_requests").select("id, status, entity_id, answers, kind").eq("id", gen.request_id).single();
    if (!req) throw new Error("Request not found");
    const answers = cleanAnswers(req.answers, req.kind as ModelKind);
    const chosen = gen.source === "image" ? await tripoPicture(supabase, req, answers) : null;
    const picture = chosen ? await loadPicture(supabase, chosen) : null;
    if (gen.source === "image" && !picture) throw new Error("The picture is gone or too big. Paint or pick another, or use words only.");
    if (gen.preset === "high" && !picture) throw new Error("High quality needs the picture. Paint one first, or pick Standard.");
    const s = await session(supabase, userId);
    let imageUrl: string | null = null;
    if (picture) {
      // Free on Rapid's side; gives a link Rapid can always read (our signed links expire).
      const ext = picture.type === "image/png" ? "png" : picture.type === "image/jpeg" ? "jpg" : "webp";
      const up = await s.call("upload_image", { data_base64: picture.bytes.toString("base64"), filename: `concept-${gen.id}.${ext}` });
      imageUrl = findString(up, "url", "image_url", "uploaded_url");
      if (!imageUrl) throw new Error("Rapid Assets didn't take the picture.");
    }
    const out = await s.call("generate_3d_model", {
      prompt: gen.prompt,
      ...(imageUrl ? { image_url: imageUrl } : {}),
      quality: gen.preset === "high" ? "high" : "standard",
      texture: true,
      pbr: true,
      face_limit: FACES[answers.level ?? "high"] ?? FACES.high,
      asset_type: ASSET_TYPE[req.kind as ModelKind] ?? "prop",
      apply_style_spec: false,
      project_name: RAPID_PROJECT,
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

/** Asks Rapid Assets once how a try is going; saves the model when it's finished. */
export async function checkRapid(supabase: Client, userId: string, gen: ModelGenerationRow): Promise<ModelGenerationRow> {
  if (!["queued", "running"].includes(gen.status) || !gen.task_id) return gen;
  const s = await session(supabase, userId);
  const job = await s.call("get_job_status", { job_id: gen.task_id, wait_seconds: 0 });
  const state = taskState(findString(job, "status", "state"));
  const progress = Math.max(0, Math.min(100, Math.round(findNumber(job, "progress", "percent") ?? gen.progress)));
  const credits = findNumber(job, "credits_charged", "charged", "credits_used", "cost_credits");
  if (state === "pending" || state === "running") {
    const { data } = await supabase.from("model_generations").update({ status: state === "running" || progress > 0 ? "running" : "queued", progress }).eq("id", gen.id).select("*").single();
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
    const links = await s.call("get_download_links", { job_id: gen.task_id, format: "glb" });
    const modelUrl = findString(links, "glb", "url", "download_url", "signed_url", "file_url", "model_url");
    if (!modelUrl) {
      console.info(`[rapid] no model link; fields: ${fieldNames(links)}`);
      throw new Error("Rapid Assets finished but gave no download link. Downloads need a paid plan.");
    }
    const glb = await download(modelUrl, MAX_MODEL_BYTES);
    if (glb === "too-big") throw new Error("The model is over 15 MB. Try a lower detail level on the request.");
    if (!glb) throw new Error("The model couldn't be downloaded from Rapid Assets.");
    const { data: req } = await supabase.from("model_requests").select("id, world_id, name, model_asset_id, status").eq("id", gen.request_id).single();
    if (!req) throw new Error("Request not found");
    const label = gen.preset === "high" ? "high" : "standard";
    const modelAssetId = await saveAsset(supabase, req.world_id, `${req.name} (Rapid Assets ${label}).glb`, glb, "model/gltf-binary", "glb", ["3d", "model", "rapid-assets"], "Rapid Assets");
    let renderAssetId: string | null = null;
    const previewUrl = findString(job, "preview_url", "thumbnail_url", "preview", "thumbnail", "render_url");
    if (!previewUrl) console.info(`[rapid] no preview in the job answer; fields: ${fieldNames(job)}`);
    if (previewUrl) {
      const pic = await download(previewUrl, 5 * 1024 ** 2).catch(() => null);
      if (pic && pic !== "too-big") renderAssetId = await saveAsset(supabase, req.world_id, `${req.name} (Rapid Assets preview)`, pic, sniffImage(pic), null, ["3d", "render", "rapid-assets"], "Rapid Assets").catch(() => null);
    }
    const { data } = await supabase.from("model_generations").update({ status: "done", progress: 100, model_asset_id: modelAssetId, render_asset_id: renderAssetId, credits_used: credits ?? gen.credits_estimate, finished_at: end }).eq("id", gen.id).select("*").single();
    const use = RESULT_RULE === "use" || (RESULT_RULE === "first" && (!req.model_asset_id || req.status !== "done"));
    if (use) await linkModel(supabase, req.id, modelAssetId, renderAssetId);
    return data ?? gen;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Saving the model failed.";
    const { data } = await supabase.from("model_generations").update({ status: "failed", error: msg.slice(0, 2000), credits_used: credits ?? gen.credits_estimate, finished_at: end }).eq("id", gen.id).select("*").single();
    return data ?? gen;
  }
}

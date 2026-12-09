import "server-only";
import { requireUser } from "@/features/worlds/data";
import { imageMime, PICTURE_MODELS, pictureCostUsd, pictureFromReply, pictureModel, pictureSize, type PictureShape } from "./config";

// The Cloudflare call behind every AI picture (picture-ai.ts for lore pictures, models3d for 3D
// concept pictures). Server only: the token never reaches the browser.

export function cloudflareTarget() {
  const model = pictureModel();
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim();
  if (!account || !token) return null;
  const base = process.env.CLOUDFLARE_AI_BASE?.trim() || "https://api.cloudflare.com/client/v4";
  return { url: `${base}/accounts/${account}/ai/run/${PICTURE_MODELS[model].id}`, token, model };
}

export type Painted = { ok: true; bytes: Buffer; mime: string; base64: string; modelLabel: string } | { ok: false; error: string };

/** Paints `prompt` as written (no style words added) at the shape's size, and logs it against the daily limit. */
export async function paintRaw(prompt: string, shape: PictureShape, size?: { width: number; height: number }): Promise<Painted> {
  const cf = cloudflareTarget();
  if (!cf) return { ok: false, error: "AI pictures aren't set up yet." };
  const m = PICTURE_MODELS[cf.model];
  const fields: Record<string, string | number> = m.sized ? { prompt, ...(size ?? pictureSize(shape, cf.model)) } : { prompt, steps: 4 };
  let body: unknown;
  try {
    // FLUX.2 takes multipart form fields (fetch sets the boundary header); FLUX.1 takes JSON.
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
    const res = await fetch(cf.url, {
      method: "POST",
      headers: m.multipart ? { Authorization: `Bearer ${cf.token}` } : { Authorization: `Bearer ${cf.token}`, "Content-Type": "application/json" },
      body: m.multipart ? form : JSON.stringify(fields),
      signal: AbortSignal.timeout(60_000),
    });
    body = await res.json().catch(() => null);
    if (!res.ok) {
      console.error("[picture-ai]", res.status, JSON.stringify(body).slice(0, 300));
      if (res.status === 401 || res.status === 403) return { ok: false, error: "Cloudflare rejected the token. Check CLOUDFLARE_AI_TOKEN in Vercel." };
      if (res.status === 429) return { ok: false, error: "Cloudflare's free pictures for today are used up. Try again tomorrow." };
      return { ok: false, error: "Couldn't make a picture. Try different words." };
    }
  } catch {
    return { ok: false, error: "Couldn't reach Cloudflare. Try again in a moment." };
  }
  const img = pictureFromReply(body);
  if (!img) return { ok: false, error: "Couldn't make a picture. Try different words." };
  const { supabase } = await requireUser();
  await supabase.from("ai_usage").insert({ feature: "picture", model: m.id.slice(0, 80), input_tokens: 0, output_tokens: 0, cost_usd: pictureCostUsd(shape, cf.model) });
  const bytes = Buffer.from(img, "base64");
  return { ok: true, bytes, mime: imageMime(bytes) ?? "image/jpeg", base64: img, modelLabel: m.label };
}

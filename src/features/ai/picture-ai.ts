"use server";

import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { aiOverview } from "./client";
import { budgetState, dayStart, PICTURE_COST_USD, PICTURE_SHAPES, pictureBody, pictureFromReply, PICTURES_PER_DAY, type PictureShape } from "./config";

// AI pictures for homebrew entries when the built-in art has nothing that fits (Carter's pick, Dec 6:
// Cloudflare Workers AI, FLUX.1 schnell, inside Cloudflare's free daily allowance). Server only: the
// token never reaches the browser. Needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN; without them
// the button stays hidden. Uses the same AI switch, feature toggle and monthly meter as Claude.

const MODEL = "@cf/black-forest-labs/flux-1-schnell";

function cloudflare() {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim();
  if (!account || !token) return null;
  const base = process.env.CLOUDFLARE_AI_BASE?.trim() || "https://api.cloudflare.com/client/v4";
  return { url: `${base}/accounts/${account}/ai/run/${MODEL}`, token };
}

type Ready = { ready: true; left: number } | { ready: false; why: string };

async function readiness(): Promise<Ready> {
  if (!cloudflare()) return { ready: false, why: "AI pictures aren't set up yet." };
  if (["off", "0", "false", "no"].includes((process.env.AI_ENABLED ?? "").trim().toLowerCase())) return { ready: false, why: "AI is switched off." };
  const o = await aiOverview();
  if (o.off.includes("picture")) return { ready: false, why: "AI pictures are off in AI settings." };
  if (budgetState(o.spent, o.limit) === "stop") return { ready: false, why: "This month's AI limit is used up." };
  const { supabase } = await requireUser();
  const { count } = await supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("feature", "picture").gte("created_at", dayStart());
  const left = PICTURES_PER_DAY - (count ?? 0);
  if (left <= 0) return { ready: false, why: `You've made ${PICTURES_PER_DAY} pictures today. More tomorrow.` };
  return { ready: true, left };
}

/** Whether the "Make one with AI" button should show, and how many are left today. */
export async function pictureAiReady(): Promise<Ready> {
  try {
    return await readiness();
  } catch {
    return { ready: false, why: "AI pictures aren't available." };
  }
}

const subject = z.string().trim().min(2).max(300);

/** One painted picture of `raw` (e.g. "an old dwarf blacksmith with a burned beard"), framed as `shape`, as a JPEG data URL. */
export async function makePicture(raw: string, shape: PictureShape = "portrait"): Promise<{ ok: true; dataUrl: string; left: number } | { ok: false; error: string }> {
  const s = subject.safeParse(raw);
  if (!s.success) return { ok: false, error: "Describe the picture in a few words first." };
  const ready = await pictureAiReady();
  if (!ready.ready) return { ok: false, error: ready.why };
  const cf = cloudflare()!;
  let body: unknown;
  try {
    const res = await fetch(cf.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cf.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(pictureBody(s.data, typeof shape === "string" && Object.hasOwn(PICTURE_SHAPES, shape) ? shape : "portrait")),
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
  await supabase.from("ai_usage").insert({ feature: "picture", model: MODEL.slice(0, 80), input_tokens: 0, output_tokens: 0, cost_usd: PICTURE_COST_USD });
  return { ok: true, dataUrl: `data:image/jpeg;base64,${img}`, left: ready.left - 1 };
}

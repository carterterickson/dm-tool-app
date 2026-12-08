"use server";

import { z } from "zod";
import { defaultWorldId, requireUser } from "@/features/worlds/data";
import { aiOverview } from "./client";
import { directPicture } from "./picture-director";
import { aiPictureName, budgetState, dayStart, imageMime, imageSize, PICTURE_MODELS, PICTURE_SHAPES, pictureBody, pictureCostUsd, pictureFromReply, pictureModel, PICTURES_PER_DAY, type PictureShape } from "./config";

// AI pictures for homebrew entries when the built-in art has nothing that fits (Carter's pick, Dec 6:
// Cloudflare Workers AI, inside Cloudflare's free daily allowance; FLUX.2 klein since Dec 7, see
// PICTURE_MODELS). Server only: the
// token never reaches the browser. Needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN; without them
// the button stays hidden. Uses the same AI switch, feature toggle and monthly meter as Claude.

function cloudflare() {
  const model = pictureModel();
  const account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_TOKEN?.trim();
  if (!account || !token) return null;
  const base = process.env.CLOUDFLARE_AI_BASE?.trim() || "https://api.cloudflare.com/client/v4";
  return { url: `${base}/accounts/${account}/ai/run/${PICTURE_MODELS[model].id}`, token, model };
}

type Ready = { ready: true; left: number } | { ready: false; why: string };

async function readiness(): Promise<Ready> {
  if (!cloudflare()) return { ready: false, why: "AI pictures aren't set up yet." };
  if (["off", "0", "false", "no"].includes((process.env.AI_ENABLED ?? "").trim().toLowerCase())) return { ready: false, why: "AI is switched off." };
  const o = await aiOverview();
  if (o.off.includes("picture")) return { ready: false, why: "AI pictures are off in AI settings." };
  if (budgetState(o.spent, o.limit) === "stop") return { ready: false, why: "This month's AI limit is used up." };
  const { supabase } = await requireUser();
  // Only painted pictures count toward the 25 a day; the director's Claude call is logged under "picture" too.
  const { count } = await supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("feature", "picture").like("model", "@cf/%").gte("created_at", dayStart());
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

type Made =
  | { ok: true; dataUrl: string; width: number | null; height: number | null; left: number; assetId: string | null; savedTo: string | null; painted: string }
  | { ok: false; error: string };

/**
 * One painted picture of `raw` (e.g. "an old dwarf blacksmith with a burned beard"), framed as `shape`.
 * It is saved to Assets on the server before the reply (Carter, Dec 6: a refresh must never waste one
 * of the 25 a day): in `worldId` when given, else the world opened last, else the first world you run.
 */
export async function makePicture(raw: string, shape: PictureShape = "portrait", worldId?: string, entityId?: string): Promise<Made> {
  const s = subject.safeParse(raw);
  if (!s.success) return { ok: false, error: "Describe the picture in a few words first." };
  const kind: PictureShape = typeof shape === "string" && Object.hasOwn(PICTURE_SHAPES, shape) ? shape : "portrait";
  const ready = await pictureAiReady();
  if (!ready.ready) return { ok: false, error: ready.why };
  const cf = cloudflare()!;
  // Claude turns the request and the entry's notes into what to paint (picture-director.ts);
  // without AI text the DM's words go as they are.
  const directed = await directPicture({ request: s.data, shape: kind, worldId: worldUuid.safeParse(worldId).success ? worldId : undefined, entityId: worldUuid.safeParse(entityId).success ? entityId : undefined }).catch((e) => {
    console.error("[picture-ai] director", e instanceof Error ? e.message : e);
    return null;
  });
  const painted = directed?.scene ?? s.data;
  const mood = directed?.mood || (await worldMood(worldId).catch(() => ""));
  let body: unknown;
  try {
    const fields = pictureBody(painted, kind, cf.model, mood);
    // FLUX.2 takes multipart form fields (fetch sets the boundary header); FLUX.1 takes JSON.
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
    const res = await fetch(cf.url, {
      method: "POST",
      headers: PICTURE_MODELS[cf.model].multipart ? { Authorization: `Bearer ${cf.token}` } : { Authorization: `Bearer ${cf.token}`, "Content-Type": "application/json" },
      body: PICTURE_MODELS[cf.model].multipart ? form : JSON.stringify(fields),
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
  await supabase.from("ai_usage").insert({ feature: "picture", model: PICTURE_MODELS[cf.model].id.slice(0, 80), input_tokens: 0, output_tokens: 0, cost_usd: pictureCostUsd(kind, cf.model) });
  const bytes = Buffer.from(img, "base64");
  const mime = imageMime(bytes) ?? "image/jpeg";
  const size = imageSize(bytes);
  const saved = await saveToAssets(bytes, mime, s.data, kind, worldId, PICTURE_MODELS[cf.model].label, worldUuid.safeParse(entityId).success ? entityId : undefined).catch((e) => {
    console.error("[picture-ai] save", e instanceof Error ? e.message : e);
    return null;
  });
  return { ok: true, dataUrl: `data:${mime};base64,${img}`, width: size?.width ?? null, height: size?.height ?? null, left: ready.left - 1, assetId: saved?.id ?? null, savedTo: saved?.world ?? null, painted };
}

const worldUuid = z.uuid();

/** The world an AI picture goes to: the one asked for, the one opened last, or the first one you run. Only worlds you DM (Assets is DM-only). */
/** The campaign's tone from its guide, for the picture's mood: the given world, else the default one. */
async function worldMood(worldId?: string): Promise<string> {
  const world = await targetWorld(worldId);
  if (!world) return "";
  const { supabase } = await requireUser();
  const { data } = await supabase.from("entities").select("fields").eq("world_id", world.id).eq("type", "campaign_guide").is("archived_at", null).limit(1).maybeSingle();
  const tone = (data?.fields as Record<string, string> | null)?.tone ?? "";
  return tone.split(/[.;\n]/)[0] ?? "";
}

async function targetWorld(worldId?: string): Promise<{ id: string; name: string } | null> {
  const { supabase, user } = await requireUser();
  const [{ data: owned }, { data: codm }] = await Promise.all([
    supabase.from("worlds").select("id, name, archived_at, created_at").eq("owner_id", user.id).order("created_at"),
    supabase.from("campaign_members").select("campaigns(world_id)").eq("user_id", user.id).in("role", ["owner", "co_dm"]),
  ]);
  const ids = new Set((owned ?? []).map((w) => w.id));
  const extra = [...new Set((codm ?? []).flatMap((m) => (m.campaigns?.world_id ? [m.campaigns.world_id] : [])))].filter((id) => !ids.has(id));
  const { data: shared } = extra.length ? await supabase.from("worlds").select("id, name, archived_at, created_at").in("id", extra).order("created_at") : { data: [] };
  const mine = [...(owned ?? []), ...(shared ?? [])];
  const wanted = worldUuid.safeParse(worldId).success ? worldId! : await defaultWorldId();
  const pick = mine.find((w) => w.id === wanted) ?? mine.find((w) => !w.archived_at) ?? null;
  return pick ? { id: pick.id, name: pick.name } : null;
}

/** Puts the picture in the world's Assets (Storage + row), tagged "ai" and its shape. Storage RLS: DMs only. */
async function saveToAssets(bytes: Buffer, mime: string, words: string, shape: PictureShape, worldId: string | undefined, modelLabel: string, entityId?: string): Promise<{ id: string; world: string } | null> {
  const world = await targetWorld(worldId);
  if (!world) return null;
  const { supabase } = await requireUser();
  const { data: entity } = entityId ? await supabase.from("entities").select("name").eq("id", entityId).eq("world_id", world.id).maybeSingle() : { data: null };
  const size = imageSize(bytes);
  const id = crypto.randomUUID();
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const path = `${world.id}/${id}.${ext}`;
  const up = await supabase.storage.from("assets").upload(path, bytes, { contentType: mime, upsert: false });
  if (up.error) throw new Error(up.error.message);
  const { error } = await supabase.from("assets").insert({
    id,
    world_id: world.id,
    kind: "image",
    name: aiPictureName(words, entity?.name ? { entity: entity.name, shape } : undefined),
    path,
    thumb_path: null,
    mime,
    bytes: bytes.length,
    width: size?.width ?? null,
    height: size?.height ?? null,
    tags: ["ai", shape === "body" ? "full body" : shape === "scene" ? "scene" : "portrait"],
    source: `AI picture (Cloudflare ${modelLabel}): ${words}`.slice(0, 500),
  });
  if (error) {
    await supabase.storage.from("assets").remove([path]);
    throw new Error(error.message);
  }
  return { id, world: world.name };
}

/** The last AI pictures you made (newest first), in `worldId` or in every world you run, with short-lived links. */
export async function recentAiPictures(worldId?: string, limit = 8): Promise<{ id: string; name: string; url: string; shape: PictureShape }[]> {
  try {
    const { supabase } = await requireUser();
    let q = supabase.from("assets").select("id, name, path, tags").contains("tags", ["ai"]).order("created_at", { ascending: false }).limit(Math.min(limit, 24));
    if (worldUuid.safeParse(worldId).success) q = q.eq("world_id", worldId!);
    const { data } = await q;
    if (!data?.length) return [];
    const signed = await supabase.storage.from("assets").createSignedUrls(data.map((a) => a.path), 3600);
    return data.flatMap((a, i) => {
      const url = signed.data?.[i]?.signedUrl;
      const shape: PictureShape = a.tags.includes("scene") ? "scene" : a.tags.includes("full body") ? "body" : "portrait";
      return url ? [{ id: a.id, name: a.name, url, shape }] : [];
    });
  } catch {
    return [];
  }
}

"use server";

import { z } from "zod";
import { makePicture } from "@/features/ai/picture-ai";
import type { PictureShape } from "@/features/ai/config";
import { requireUser } from "@/features/worlds/data";
import { readGrid } from "@/features/maps/geometry";
import { createMapFromAsset } from "./actions";
import type { Json } from "@/lib/supabase/types";
import { fetchPublic } from "@/lib/safe-fetch";
import { readCapped } from "@/lib/read-capped";
import { imageDims } from "@/lib/image-dims";
import { autoTags, kindFromMime, MAX_UPLOAD_BYTES, niceName } from "./files";

const uuid = z.uuid();
const OK_TYPES = /^(image\/(png|jpeg|webp|gif|avif)|audio\/(mpeg|ogg|wav|webm|mp4)|application\/pdf)$/;

/**
 * "From a link": the server fetches a picture, sound or PDF (no browser CORS limits) and saves it
 * to the world's Assets. Only https, only those types, at most 25 MB.
 */
export async function assetFromLink(input: { worldId: string; url: string; asMap: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  const worldId = uuid.parse(input.worldId);
  const url = z.url().safeParse(input.url.trim());
  if (!url.success || !url.data.startsWith("https://")) return { ok: false, error: "Paste a full https:// link." };
  const { supabase } = await requireUser();
  let res: Response;
  try {
    res = await fetchPublic(url.data, { timeoutMs: 20_000 });
  } catch {
    return { ok: false, error: "Couldn't fetch that link." };
  }
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!res.ok) return { ok: false, error: `The site answered ${res.status}.` };
  if (!OK_TYPES.test(type)) return { ok: false, error: "That link isn't a picture, sound or PDF file." };
  const size = Number(res.headers.get("content-length") ?? 0);
  if (size > MAX_UPLOAD_BYTES) return { ok: false, error: "That file is over 25 MB." };
  const bytes = await readCapped(res, MAX_UPLOAD_BYTES);
  if (!bytes) return { ok: false, error: "That file is over 25 MB." };
  const file = decodeURIComponent(new URL(url.data).pathname.split("/").pop() || "linked file");
  const id = crypto.randomUUID();
  const ext = (type.split("/")[1] ?? "bin").replace("jpeg", "jpg").replace("mpeg", "mp3").slice(0, 5);
  const path = `${worldId}/${id}.${ext}`;
  const up = await supabase.storage.from("assets").upload(path, bytes, { contentType: type, upsert: false });
  if (up.error) return { ok: false, error: up.error.message };
  // Maps need real dimensions, or they are drawn stretched to a square.
  const dims = type.startsWith("image/") ? imageDims(bytes) : null;
  const tags = autoTags(file);
  if (input.asMap && !tags.includes("map")) tags.push("map");
  const { error } = await supabase.from("assets").insert({ id, world_id: worldId, kind: kindFromMime(type), name: niceName(file), path, mime: type, bytes: bytes.length, width: dims?.width ?? null, height: dims?.height ?? null, tags, source: url.data.slice(0, 500) });
  if (error) return { ok: false, error: error.message };
  // From Maps → New map → Import: the picture becomes a battle map too, like an imported file.
  if (input.asMap && type.startsWith("image/")) {
    try {
      await createMapFromAsset({ worldId, assetId: id, name: niceName(file) });
    } catch {
      return { ok: false, error: "Saved to Assets, but the battle map couldn't be made. Open it in Assets and use it as a map." };
    }
  }
  return { ok: true };
}

/** "Paint one with AI" in Assets: the shared picture model, saved to this world's Assets. */
export async function paintAsset(input: { worldId: string; subject: string; shape: "portrait" | "body" | "scene" }): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await makePicture(input.subject, input.shape as PictureShape, uuid.parse(input.worldId));
  if (!r.ok) return r;
  if (!r.assetId || r.savedTo === null) return { ok: false, error: "The picture was made but couldn't be saved to Assets. Try again in a moment." };
  return { ok: true };
}

/** A Dungeondraft map brings its own cell size. */
export async function setMapGrid(mapId: string, cellPx: number) {
  const { supabase } = await requireUser();
  const g = readGrid({ type: "square", size: cellPx, offsetX: 0, offsetY: 0, feet: 5 });
  const { error } = await supabase.from("maps").update({ grid: g as unknown as NonNullable<Json> }).eq("id", uuid.parse(mapId));
  if (error) throw new Error(error.message);
}

/** Copies a Library asset from another of your worlds into this one, so it can be linked here. */
export async function copyToWorld(input: { assetId: string; worldId: string }): Promise<{ id: string }> {
  const { supabase } = await requireUser();
  const worldId = uuid.parse(input.worldId);
  const { data: a } = await supabase.from("assets").select("*").eq("id", uuid.parse(input.assetId)).single();
  if (!a) throw new Error("Asset not found");
  if (a.world_id === worldId) return { id: a.id };
  const id = crypto.randomUUID();
  const ext = a.path.split(".").pop() ?? "bin";
  const path = `${worldId}/${id}.${ext}`;
  const thumb = a.thumb_path ? `${worldId}/${id}.thumb.webp` : null;
  const c1 = await supabase.storage.from("assets").copy(a.path, path);
  if (c1.error) throw new Error(c1.error.message);
  if (a.thumb_path && thumb) await supabase.storage.from("assets").copy(a.thumb_path, thumb);
  const { error } = await supabase.from("assets").insert({ id, world_id: worldId, kind: a.kind, name: a.name, path, thumb_path: thumb, mime: a.mime, bytes: a.bytes, width: a.width, height: a.height, folder: a.folder, tags: a.tags, license: a.license, source: a.source });
  if (error) throw new Error(error.message);
  return { id };
}

"use server";

import { z } from "zod";
import { makePicture, pictureAiReady } from "@/features/ai/picture-ai";
import { PICTURE_SHAPES, type PictureShape } from "@/features/ai/config";
import { createMapFromAsset } from "@/features/assets/actions";

/** Whether "AI picture" can make a map now, and how many pictures are left today. */
export async function mapPictureReady() {
  return pictureAiReady();
}

/**
 * Maps' "AI picture" path: one painted top-down map from a description, saved to Assets (as every
 * AI picture is) and opened as a battle map. Uses the shared picture model and its 25-a-day limit;
 * the "map" framing is used once the picture thread adds it.
 */
export async function makeMapPicture(input: { worldId: string; subject: string }): Promise<{ ok: true; mapId: string; left: number } | { ok: false; error: string }> {
  const worldId = z.uuid().parse(input.worldId);
  const subject = z.string().trim().min(2).max(240).safeParse(input.subject);
  if (!subject.success) return { ok: false, error: "Describe the place in a few words first." };
  const shape = (Object.hasOwn(PICTURE_SHAPES, "map") ? "map" : "scene") as PictureShape;
  const words = shape === "scene" ? `top-down battle map of ${subject.data}, seen from directly above` : subject.data;
  const made = await makePicture(words, shape, worldId);
  if (!made.ok) return made;
  if (!made.assetId || made.savedTo === null) return { ok: false, error: "The picture was made but couldn't be saved to Assets." };
  const { id } = await createMapFromAsset({ worldId, assetId: made.assetId, name: subject.data.slice(0, 80) });
  return { ok: true, mapId: id, left: made.left };
}

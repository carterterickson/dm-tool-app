"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { imageSize } from "@/features/ai/config";
import { paintRaw } from "@/features/ai/paint";
import { pictureAiReady } from "@/features/ai/picture-ai";
import { requireUser } from "@/features/worlds/data";
import { cleanAnswers, type ModelKind } from "./catalog";
import { conceptPrompt } from "./tripo-prompt";
import { loreLooksFor } from "./lore-looks";
import { conceptTags } from "./tripo/picture";

// "Paint from the brief" (Carter, Dec 8, note #474): one concept picture painted from every answer
// on the request, for Tripo to build from. Uses the free AI pictures (25 a day). Saved to Assets
// (DM-only) under 3D models, tagged with the request, so Tripo uses the newest one.

const input = z.object({ requestId: z.uuid(), includeHidden: z.boolean().optional() });

/** Tall for figures so the whole body fits; square for the rest. Multiples of 64. */
const SIZE: Record<ModelKind, { width: number; height: number }> = {
  character: { width: 832, height: 1216 },
  creature: { width: 1024, height: 1024 },
  building: { width: 1024, height: 1024 },
  place: { width: 1024, height: 1024 },
  artifact: { width: 1024, height: 1024 },
};

export async function paintConcept(raw: z.input<typeof input>): Promise<{ ok: true } | { ok: false; error: string }> {
  const p = input.parse(raw);
  const { supabase } = await requireUser();
  const { data: req } = await supabase.from("model_requests").select("id, world_id, name, kind, answers").eq("id", p.requestId).maybeSingle();
  if (!req) return { ok: false, error: "Request not found." };
  // The secrets row is DM-only (RLS); the Assets insert below is DM-only too.
  const { data: secret } = await supabase.from("model_request_secrets").select("hidden").eq("request_id", req.id).maybeSingle();
  const ready = await pictureAiReady();
  if (!ready.ready) return { ok: false, error: ready.why };
  const kind = req.kind as ModelKind;
  const answers = cleanAnswers(req.answers, kind);
  const prompt = conceptPrompt({ kind, answers, hidden: secret?.hidden, includeHidden: p.includeHidden, looks: await loreLooksFor(req.world_id, kind, answers) });
  const made = await paintRaw(prompt, "body", SIZE[kind]);
  if (!made.ok) return made;
  const id = crypto.randomUUID();
  const ext = made.mime === "image/png" ? "png" : made.mime === "image/webp" ? "webp" : "jpg";
  const path = `${req.world_id}/${id}.${ext}`;
  const up = await supabase.storage.from("assets").upload(path, made.bytes, { contentType: made.mime, upsert: false });
  if (up.error) return { ok: false, error: up.error.message.includes("row-level security") ? "Only the DM can do that." : "Couldn't save the picture. Try again." };
  const size = imageSize(made.bytes);
  const { error } = await supabase.from("assets").insert({
    id,
    world_id: req.world_id,
    kind: "image",
    name: `${req.name}, concept (AI)`.slice(0, 200),
    path,
    mime: made.mime,
    bytes: made.bytes.length,
    width: size?.width ?? null,
    height: size?.height ?? null,
    folder: "3D models",
    tags: ["ai", ...conceptTags(req.id)],
    source: `AI picture (Cloudflare ${made.modelLabel}) for Tripo: ${prompt}`.slice(0, 500),
  });
  if (error) {
    await supabase.storage.from("assets").remove([path]);
    return { ok: false, error: error.message.includes("row-level security") ? "Only the DM can do that." : "Couldn't save the picture. Try again." };
  }
  revalidatePath(`/w/${req.world_id}/assets/models/${req.id}`);
  return { ok: true };
}

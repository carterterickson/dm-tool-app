"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { requireUser } from "@/features/worlds/data";

const uuid = z.uuid();

export type PhotoResult = { ok: true; count: number } | { ok: false; error: string };

const dateLabel = () => new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * A photo of notes lands in the Inbox (Stage 9). The browser already uploaded it to Assets;
 * this saves an idea that points at it, so the DM can read it later or let the AI read it now.
 */
export async function addPhotoIdea(input: { worldId: string; assetId: string; caption?: string }): Promise<{ id: string }> {
  const worldId = uuid.parse(input.worldId);
  const assetId = uuid.parse(input.assetId);
  const caption = z.string().trim().max(4000).catch("").parse(input.caption ?? "");
  const { supabase } = await requireUser();
  const { data: asset } = await supabase.from("assets").select("id, tags").eq("id", assetId).eq("world_id", worldId).maybeSingle();
  if (!asset) throw new Error("That photo didn't upload. Try again.");
  // Tagged so it's easy to find (and clear out) in Assets later.
  const tags = [...new Set([...((asset.tags as string[] | null) ?? []), "inbox", "notes"])];
  await supabase.from("assets").update({ tags, folder: "Inbox photos" }).eq("id", assetId);
  const name = caption ? caption.split("\n")[0].slice(0, 120) : `Photo of notes · ${dateLabel()}`;
  const { data, error } = await supabase
    .from("entities")
    .insert({ world_id: worldId, type: "inbox", name, body: { md: caption }, fields: { photo: assetId, via: "photo" } })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/inbox`);
  return { id: data.id };
}

const notesSchema = z.object({
  notes: z
    .array(
      z.object({
        title: z.string().describe("A short title for this one idea, under 80 characters"),
        text: z.string().describe("The note's words, copied as written. Fix only obvious spelling slips."),
      }),
    )
    .describe("One entry per separate idea on the page, top to bottom. Empty if the photo has no readable notes."),
});

const SYSTEM =
  "You read a photo of a tabletop game master's handwritten or printed notes. Copy each separate idea on the page as its own note, in the order it appears. Don't invent anything, don't summarise, and leave out doodles and crossed-out words.";

/** Read a photo idea with the AI: each idea on the page becomes its own Inbox idea, with the photo kept on each. */
export async function readPhotoIdea(input: { worldId: string; id: string }): Promise<PhotoResult> {
  const worldId = uuid.parse(input.worldId);
  const id = uuid.parse(input.id);
  const { supabase } = await requireUser();
  const { data: idea } = await supabase.from("entities").select("id, fields").eq("id", id).eq("world_id", worldId).eq("type", "inbox").maybeSingle();
  const photo = String(((idea?.fields ?? {}) as Record<string, unknown>).photo ?? "");
  if (!idea || !photo) return { ok: false, error: "That photo idea is gone. Reload the inbox." };
  const { data: asset } = await supabase.from("assets").select("path, mime").eq("id", photo).maybeSingle();
  if (!asset) return { ok: false, error: "The photo is missing from Assets." };
  const file = await supabase.storage.from("assets").download(asset.path);
  if (file.error || !file.data) return { ok: false, error: "Couldn't open the photo." };
  const mime = (["image/webp", "image/jpeg", "image/png", "image/gif"] as const).find((m) => m === asset.mime) ?? "image/webp";
  const data = Buffer.from(await file.data.arrayBuffer()).toString("base64");
  const res = await runAi({
    feature: "inbox",
    system: SYSTEM,
    prompt: "Copy the ideas in this photo of my notes.",
    images: [{ mediaType: mime, data }],
    schema: notesSchema,
    effort: "low",
    maxTokens: 3000,
  });
  if (!res.ok) return res;
  const notes = res.data.notes.map((n) => ({ title: n.title.trim().slice(0, 120), text: n.text.trim().slice(0, 4000) })).filter((n) => n.text);
  if (!notes.length) return { ok: false, error: "The AI couldn't find readable notes in this photo." };
  const { error } = await supabase.from("entities").insert(
    notes.map((n) => ({
      world_id: worldId,
      type: "inbox",
      name: n.title || n.text.split("\n")[0].slice(0, 120),
      body: { md: n.text },
      fields: { photo, via: "photo", read: "1" },
    })),
  );
  if (error) return { ok: false, error: error.message };
  await supabase.from("entities").delete().eq("id", id).eq("type", "inbox");
  revalidatePath(`/w/${worldId}/inbox`);
  return { ok: true, count: notes.length };
}

/** The DM typed what the photo says: the words become the idea, the photo stays attached. */
export async function typePhotoIdea(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const id = uuid.parse(form.get("id"));
  const text = z.string().trim().min(1).max(4000).parse(form.get("text"));
  const { supabase } = await requireUser();
  const { data: cur } = await supabase.from("entities").select("fields").eq("id", id).eq("world_id", worldId).maybeSingle();
  const fields = { ...((cur?.fields ?? {}) as Record<string, unknown>), read: "1" };
  const { error } = await supabase
    .from("entities")
    .update({ name: text.split("\n")[0].slice(0, 120), body: { md: text }, fields })
    .eq("id", id)
    .eq("world_id", worldId)
    .eq("type", "inbox");
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/inbox`);
}

"use server";

import { z } from "zod";
import { markClueFound } from "@/features/sessions/actions";
import { requireUser } from "@/features/worlds/data";

const uuid = z.uuid();
const handout = z.object({
  id: z.uuid().optional(),
  worldId: z.uuid(),
  title: z.string().trim().max(200),
  style: z.enum(["letter", "wanted", "newspaper", "journal", "image"]),
  body: z.string().max(8000),
  assetId: z.uuid().nullable(),
  clueId: z.uuid().nullable(),
});

export async function saveHandout(input: z.input<typeof handout>): Promise<string> {
  const h = handout.parse(input);
  const { supabase } = await requireUser();
  const row = { world_id: h.worldId, title: h.title, style: h.style, body: h.body, asset_id: h.assetId, clue_id: h.clueId };
  if (h.id) {
    const { error } = await supabase.from("handouts").update(row).eq("id", h.id);
    if (error) throw new Error(error.message);
    return h.id;
  }
  const { data, error } = await supabase.from("handouts").insert(row).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function deleteHandout(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("handouts").delete().eq("id", uuid.parse(id));
  if (error) throw new Error(error.message);
}

/** T-09.03.03: revealing marks the linked clue found in the session log. */
export async function revealHandout(input: { id: string; sessionId: string | null }) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("handouts").update({ revealed_at: new Date().toISOString() }).eq("id", uuid.parse(input.id)).select("clue_id").single();
  if (error) throw new Error(error.message);
  if (data.clue_id && input.sessionId) await markClueFound({ sessionId: uuid.parse(input.sessionId), clueId: data.clue_id });
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { KINDS, type TableRel } from "./relations";

const uuid = z.uuid();
const input = z.object({
  worldId: uuid,
  from: uuid,
  to: uuid,
  kind: z.enum(KINDS.map((k) => k.key) as [string, ...string[]]),
  label: z.string().trim().max(120),
  reverse: z.string().trim().max(120),
  attitude: z.number().int().min(-3).max(3),
  note: z.string().trim().max(2000),
  since: z.string().trim().max(120),
});
export type RelInput = z.input<typeof input>;

/** Add a typed relationship (T-01.05.01). */
export async function addRelationship(raw: RelInput): Promise<TableRel> {
  const v = input.parse(raw);
  if (v.from === v.to) throw new Error("Pick two different entries.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("relationships")
    .insert({ world_id: v.worldId, from_id: v.from, to_id: v.to, kind: v.kind, label: v.label, reverse_label: v.reverse, attitude: v.attitude, note: v.note, since: v.since })
    .select("id, from_id, to_id, kind, label, reverse_label, attitude, note, since")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${v.worldId}/lore/graph`);
  return data;
}

/** Remove one relationship row. */
export async function removeRelationship(worldId: string, id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("relationships").delete().eq("id", uuid.parse(id)).eq("world_id", uuid.parse(worldId));
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/lore/graph`);
}

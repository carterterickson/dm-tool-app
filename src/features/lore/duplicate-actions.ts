"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { connectionFor } from "./connections";

const uuid = z.uuid();
const pair = z.object({ worldId: uuid, aId: uuid, bId: uuid });

async function dismiss(worldId: string, x: string, y: string) {
  const { supabase } = await requireUser();
  const [a_id, b_id] = x < y ? [x, y] : [y, x];
  const { error } = await supabase.from("duplicate_dismissals").upsert({ world_id: worldId, a_id, b_id });
  if (error) throw new Error(error.message.includes("duplicate_dismissals") ? "Run the duplicate_dismissals SQL in Supabase first." : error.message);
}

/** "Not duplicates": the pair stops showing on Possible duplicates. */
export async function markNotDuplicate(raw: z.input<typeof pair>) {
  const v = pair.parse(raw);
  if (v.aId === v.bId) throw new Error("Pick two different entries.");
  await dismiss(v.worldId, v.aId, v.bId);
  revalidatePath(`/w/${v.worldId}/lore/duplicates`);
  revalidatePath(`/w/${v.worldId}/lore`);
}

/** "Related, not duplicates": link them in Relationships (e.g. "sits beneath") and stop showing the pair. */
export async function markRelated(raw: z.input<typeof pair> & { label: string }) {
  const v = pair.extend({ label: z.string().trim().min(1, "Pick how they connect.").max(120) }).parse(raw);
  if (v.aId === v.bId) throw new Error("Pick two different entries.");
  const c = connectionFor(v.label);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("relationships").insert({ world_id: v.worldId, from_id: v.aId, to_id: v.bId, kind: c.kind, label: c.label, reverse_label: c.reverse });
  if (error) throw new Error(error.message);
  // The relationship alone hides the pair; the dismissal keeps it hidden if that link is removed later.
  await dismiss(v.worldId, v.aId, v.bId).catch(() => {});
  revalidatePath(`/w/${v.worldId}/lore/duplicates`);
  revalidatePath(`/w/${v.worldId}/lore`);
  revalidatePath(`/w/${v.worldId}/lore/graph`);
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";

/** Put an entry back the way it was, or bring it back from the trash (T-00.09.02, T-00.09.03). */
export async function restoreRevision(input: { worldId: string; id: number }) {
  const worldId = z.uuid().parse(input.worldId);
  const id = z.number().int().positive().parse(input.id);
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("restore_revision", { p_id: id });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
  return data;
}

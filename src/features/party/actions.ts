"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { SAVES_LINE_MAX } from "@/features/players/aids";
import { cleanStats, type Stats } from "./quick-stats";

const uuid = z.uuid();
const rowSchema = z.array(z.object({ id: uuid, stats: z.record(z.string(), z.string().max(SAVES_LINE_MAX)) })).max(20);

/** Save quick stats for several PCs at once (T-12.07.01). Only the quick-stat keys change. */
export async function savePartyStats(input: { worldId: string; rows: { id: string; stats: Stats }[] }) {
  const worldId = uuid.parse(input.worldId);
  const rows = rowSchema.parse(input.rows);
  const { supabase } = await requireUser();
  const ids = rows.map((r) => r.id);
  const { data, error } = await supabase.from("entities").select("id, fields").in("id", ids).eq("type", "pc").eq("world_id", worldId);
  if (error) throw new Error(error.message);
  for (const cur of data ?? []) {
    const row = rows.find((r) => r.id === cur.id)!;
    const fields = { ...((cur.fields ?? {}) as Record<string, string>), ...cleanStats(row.stats as Stats) };
    const { error: upError } = await supabase.from("entities").update({ fields }).eq("id", cur.id);
    if (upError) throw new Error(upError.message);
  }
  revalidatePath(`/w/${worldId}`, "layout");
  return data?.length ?? 0;
}

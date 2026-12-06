"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { SCENE_TYPE } from "./scene";

const uuid = z.uuid();
const STATUSES = ["ready", "maybe", "played", "skipped"] as const;

/** Save the suggested order of a campaign's scenes (T-04.04.05). RLS limits writes to the DM. */
export async function setSceneOrder(input: { worldId: string; campaignId: string; order: { id: string; order: number }[] }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const order = z.array(z.object({ id: uuid, order: z.number().int().min(1).max(999) })).max(100).parse(input.order);
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").select("id, fields").eq("campaign_id", campaignId).eq("type", SCENE_TYPE).in("id", order.map((o) => o.id));
  if (error) throw new Error(error.message);
  for (const row of data) {
    const n = order.find((o) => o.id === row.id)!.order;
    const fields = { ...((row.fields ?? {}) as Record<string, string>), order: String(n) };
    const { error: e } = await supabase.from("entities").update({ fields }).eq("id", row.id);
    if (e) throw new Error(e.message);
  }
  revalidatePath(`/w/${worldId}/c/${campaignId}/scenes`);
}

/** Mark a scene ready, maybe ("might not happen"), played or skipped. */
export async function setSceneStatus(input: { worldId: string; campaignId: string; id: string; status: (typeof STATUSES)[number] }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const status = z.enum(STATUSES).parse(input.status);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").update({ status }).eq("id", uuid.parse(input.id)).eq("campaign_id", campaignId).eq("type", SCENE_TYPE);
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/c/${campaignId}/scenes`);
}

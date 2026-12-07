"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";

const uuid = z.uuid();

/**
 * "Players know this" on a wiki page (Stage 9, Q27): on shows the whole page in this campaign's
 * player wiki, off hides it there. Uses set_reveal, so Postgres checks the DM and filters players.
 */
export async function setPlayersKnow(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const entityId = uuid.parse(form.get("entityId"));
  const on = form.get("on") === "true";
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_reveal", { p_entity: entityId, p_campaign: campaignId, p_tier: on ? "full" : "hidden" });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
}

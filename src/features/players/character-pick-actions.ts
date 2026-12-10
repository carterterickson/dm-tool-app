"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { refuseInPreview } from "./data";

const uuid = z.uuid();
const str = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

/** "That's me": the player takes a character nobody plays yet (first-time review, choice 7). */
export async function claimPc(form: FormData) {
  const campaignId = uuid.parse(form.get("campaignId"));
  const entityId = uuid.parse(form.get("entityId"));
  await refuseInPreview(campaignId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("claim_pc", { p_campaign: campaignId, p_entity: entityId });
  if (error) throw new Error(error.message);
  revalidatePath(`/play/${campaignId}`, "layout");
}

/** A new character, sent to the DM's Approvals; approving it links it to this player. */
export async function requestPc(form: FormData) {
  const campaignId = uuid.parse(form.get("campaignId"));
  const name = str(form.get("name"), 200);
  if (!name) throw new Error("Give your character a name");
  await refuseInPreview(campaignId);
  const about = str(form.get("about"), 2000) || "A new player character.";
  const { supabase } = await requireUser();
  const { error } = await supabase.from("proposals").insert({ campaign_id: campaignId, kind: "new", entity_type: "pc", name, body: about });
  if (error) throw new Error(error.message);
  revalidatePath(`/play/${campaignId}`, "layout");
}

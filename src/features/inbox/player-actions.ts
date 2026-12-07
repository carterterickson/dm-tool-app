"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { decideProposal } from "@/features/proposals/actions";

/** Inbox buttons for a player's entry: Add to wiki (approve as written) or Not now (decline). */
export async function decidePlayerEntry(form: FormData) {
  const worldId = z.uuid().parse(form.get("worldId"));
  const campaignId = z.uuid().parse(form.get("campaignId"));
  const id = z.uuid().parse(form.get("id"));
  const verdict = z.enum(["approved", "rejected"]).parse(form.get("verdict"));
  await decideProposal({ worldId, campaignId, id, verdict });
  revalidatePath(`/w/${worldId}/inbox`);
}

"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { pitchLore } from "@/features/proposals/actions";

/**
 * The players' wiki "New entry" (Carter, Dec 7): a quick pitch (kind, name, what you know) that
 * lands in the DM's Inbox under "From your players". Same proposals table and rules as Pitch lore.
 */
export async function submitWikiEntry(form: FormData) {
  const campaignId = z.uuid().parse(form.get("campaignId"));
  const name = z.string().trim().min(1).max(200).parse(form.get("name"));
  await pitchLore({
    campaignId,
    kind: "new",
    type: String(form.get("type") ?? ""),
    name,
    body: z.string().trim().min(1).max(20000).parse(form.get("body")),
  });
  redirect(`/play/${campaignId}/wiki/new?sent=${encodeURIComponent(name.slice(0, 80))}`);
}

"use server";

import { revalidatePath } from "next/cache";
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

// ── One "Give to" row for every handout (usage test pick A, Dec 10) ──

const give = z.object({
  worldId: uuid,
  campaignId: uuid,
  /** "letter": a written handout from this page; "file": a picture or PDF from Assets. */
  kind: z.enum(["letter", "file"]),
  id: uuid,
  /** "party" or one player's user id. */
  to: z.union([z.literal("party"), uuid]),
});

export type Given = { id: string; userId: string | null; at: string };

/** Who a handout was given to in this campaign, newest first. */
export async function givenTo(input: { campaignId: string; kind: "letter" | "file"; id: string }): Promise<Given[]> {
  const { supabase } = await requireUser();
  const q =
    input.kind === "letter"
      ? supabase.from("letter_reveals").select("id, user_id, revealed_at").eq("campaign_id", uuid.parse(input.campaignId)).eq("handout_id", uuid.parse(input.id))
      : supabase.from("handout_reveals").select("id, user_id, revealed_at").eq("campaign_id", uuid.parse(input.campaignId)).eq("asset_id", uuid.parse(input.id));
  const { data, error } = await q.order("revealed_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id, userId: r.user_id, at: r.revealed_at }));
}

/** Give a letter or file to the party's phones or one player's phone. One player gets a nudge. */
export async function giveHandout(raw: z.input<typeof give>): Promise<Given[]> {
  const g = give.parse(raw);
  const { supabase } = await requireUser();
  const userId = g.to === "party" ? null : g.to;
  const at = new Date().toISOString();
  const { error } =
    g.kind === "letter"
      ? await supabase.from("letter_reveals").upsert({ campaign_id: g.campaignId, handout_id: g.id, user_id: userId, revealed_at: at }, { onConflict: "campaign_id,handout_id,user_id" })
      : await supabase.from("handout_reveals").upsert({ campaign_id: g.campaignId, asset_id: g.id, user_id: userId, caption: "", revealed_at: at }, { onConflict: "campaign_id,asset_id,user_id" });
  if (error) throw new Error(error.message);
  if (userId) {
    const { data: h } = g.kind === "letter" ? await supabase.from("handouts").select("title").eq("id", g.id).single() : { data: null };
    const { data: a } = g.kind === "file" ? await supabase.from("assets").select("name").eq("id", g.id).single() : { data: null };
    const name = h?.title || a?.name || "a handout";
    await supabase.from("player_nudges").insert({ campaign_id: g.campaignId, user_id: userId, text: `New handout just for you: ${name}. Open Handouts to see it.` });
  }
  revalidatePath(`/w/${g.worldId}/handouts`);
  revalidatePath(`/play/${g.campaignId}/handouts`);
  return givenTo({ campaignId: g.campaignId, kind: g.kind, id: g.id });
}

/** Take a handout back from the party or one player. */
export async function takeBackHandout(raw: { worldId: string; campaignId: string; kind: "letter" | "file"; id: string; revealId: string }): Promise<Given[]> {
  const worldId = uuid.parse(raw.worldId);
  const campaignId = uuid.parse(raw.campaignId);
  const { supabase } = await requireUser();
  const table = raw.kind === "letter" ? "letter_reveals" : "handout_reveals";
  const { error } = await supabase.from(table).delete().eq("id", uuid.parse(raw.revealId)).eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/handouts`);
  revalidatePath(`/play/${campaignId}/handouts`);
  return givenTo({ campaignId, kind: raw.kind, id: raw.id });
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { patchPrep } from "@/features/sessions/patch-prep";
import { logEvent, revealSecret } from "@/features/sessions/actions";
import { requireUser } from "@/features/worlds/data";
import { readRunPlan, readTaps, revealNudge, swapIn, type OutcomeTap } from "./run-blocks";

const uuid = z.uuid();

async function sessionPrep(sessionId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("sessions").select("id, number, campaign_id, prep").eq("id", uuid.parse(sessionId)).single();
  if (error || !data) throw new Error("Session not found");
  return data;
}

/**
 * An outcome tap (Stage 4): a bookmark with the time, saved in `sessions.prep.taps` for the
 * After page, and logged so it shows in the session log too.
 */
export async function saveTap(input: { sessionId: string; blockId: string; blockName: string; outcome: string; note?: string }) {
  const s = await sessionPrep(input.sessionId);
  const tap: OutcomeTap = {
    blockId: uuid.parse(input.blockId),
    outcome: z.string().trim().min(1).max(300).parse(input.outcome),
    at: new Date().toISOString(),
    ...(input.note?.trim() ? { note: z.string().trim().max(1000).parse(input.note) } : {}),
  };
  await patchPrep(s.id, { taps: [...readTaps(s.prep), tap] });
  const name = z.string().trim().max(200).parse(input.blockName).replace(/[\]\n]/g, "");
  const event = await logEvent({
    sessionId: s.id,
    kind: "moment",
    text: `@[${name}](${tap.blockId}): ${tap.outcome}${tap.note ? `. ${tap.note}` : ""}`,
    entityId: tap.blockId,
  });
  return { tap, event };
}

/** Add or change the note on the last tap of a block. */
export async function noteTap(input: { sessionId: string; at: string; note: string }) {
  const s = await sessionPrep(input.sessionId);
  const note = z.string().trim().max(1000).parse(input.note);
  const taps = readTaps(s.prep).map((t) => (t.at === input.at ? { ...t, ...(note ? { note } : { note: undefined }) } : t));
  await patchPrep(s.id, { taps });
  return taps;
}

/** Swap a spare block in right after the block in play (Off script! → Spare blocks). */
export async function swapSpare(input: { sessionId: string; spareId: string; currentId: string | null }) {
  const s = await sessionPrep(input.sessionId);
  const raw = (s.prep && typeof s.prep === "object" ? (s.prep as Record<string, unknown>).blocks : null) ?? {};
  const plan = readRunPlan(s.prep);
  const spare = uuid.parse(input.spareId);
  if (!plan.spares.includes(spare)) throw new Error("That block isn't a spare tonight.");
  const next = swapIn(plan, spare, input.currentId ? uuid.parse(input.currentId) : null);
  // Keep the rest of Prep's blocks object (deepen, reveals) as it is.
  await patchPrep(s.id, { blocks: { ...(raw as Record<string, unknown>), order: next.order, spares: next.spares } });
  return next;
}

/** A tonight-only rewrite of a block (Reskin), kept beside the block, never over it. */
export async function saveReskin(input: { sessionId: string; blockId: string; reskin: { name: string; read_aloud: string; npc_lines: string } | null }) {
  const s = await sessionPrep(input.sessionId);
  const id = uuid.parse(input.blockId);
  const prev = (s.prep && typeof s.prep === "object" ? (s.prep as Record<string, unknown>).reskins : null) as Record<string, unknown> | null;
  const all: Record<string, unknown> = prev && typeof prev === "object" && !Array.isArray(prev) ? { ...prev } : {};
  if (input.reskin) {
    all[id] = z.object({ name: z.string().trim().max(200), read_aloud: z.string().max(4000), npc_lines: z.string().max(4000) }).parse(input.reskin);
  } else delete all[id];
  await patchPrep(s.id, { reskins: all });
  return all;
}

/**
 * Reveal (Stage 4): the entry becomes known to the campaign's players at once. The server
 * sets its reveal tier (players read it only through player_wiki, which filters DM-only data),
 * then nudges every player's phone with a link to it. Nothing DM-only crosses here.
 */
export async function revealToPlayers(input: { sessionId: string; entityId: string }) {
  const s = await sessionPrep(input.sessionId);
  const entityId = uuid.parse(input.entityId);
  const { supabase } = await requireUser();
  const { data: e, error: eErr } = await supabase.from("entities").select("id, name, type, world_id, campaign_id").eq("id", entityId).single();
  if (eErr || !e) throw new Error("Entry not found");
  if (e.campaign_id && e.campaign_id !== s.campaign_id) throw new Error("That entry belongs to another campaign");
  const { error } = await supabase.rpc("set_reveal", { p_entity: entityId, p_campaign: s.campaign_id, p_tier: "full" });
  if (error) throw new Error(error.message);
  const { data: members } = await supabase.from("campaign_members").select("user_id").eq("campaign_id", s.campaign_id).eq("role", "player");
  const players = (members ?? []).map((m) => m.user_id);
  if (players.length) {
    const text = revealNudge(e.name, e.id);
    const { error: nErr } = await supabase.from("player_nudges").insert(players.map((user_id) => ({ campaign_id: s.campaign_id, user_id, text })));
    if (nErr) throw new Error(nErr.message);
  }
  // A secret also counts as revealed in the story tools (status, revealed_to/in), like the Secrets card's Reveal.
  const secret = e.type === "secret";
  const event = secret
    ? await revealSecret({ sessionId: s.id, secretId: e.id, to: "the players" })
    : await logEvent({
        sessionId: s.id,
        kind: "reveal",
        text: `Showed @[${e.name.replace(/[\]\n]/g, "")}](${e.id}) to the players`,
        entityId: e.id,
      });
  revalidatePath(`/play/${s.campaign_id}`, "layout");
  return { event, players: players.length, name: e.name, secret };
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { featureReady, runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { readTaps } from "@/features/cockpit/run-blocks";
import { patchPrep } from "@/features/sessions/patch-prep";
import { requireUser } from "@/features/worlds/data";
import { changeRenown } from "./actions";
import { renownTracks } from "./data";
import { readAutoRenown, suggestions, tierOf, type AutoChange, type AutoRenown, type Consequence } from "./renown";
import type { Json } from "@/lib/supabase/types";

// Party renown, managed for you (Carter's pick A, Dec 7): after the session, renown moves on its
// own from what happened at the table, each change with its reason, and Undo or Change.

const uuid = z.uuid();
const KEY = "renown_auto";

const judged = z.object({
  changes: z.array(
    z.object({
      track: z.string().describe("The tracked faction or region, by its exact name from the list."),
      by: z.number().int().describe("-2, -1, +1 or +2."),
      why: z.string().describe("What the party did tonight that moved it, in under 15 words."),
    }),
  ),
});

async function sessionFor(sessionId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("sessions").select("id, number, status, campaign_id, prep, campaigns(world_id)").eq("id", sessionId).single();
  if (error) throw new Error(error.message);
  const world = Array.isArray(data.campaigns) ? data.campaigns[0] : data.campaigns;
  return { ...data, worldId: (world as { world_id?: string } | null)?.world_id ?? "" };
}

/** A run still "running" after this long was cut off (a crash, a closed tab) and may be resumed. */
const STALE_MS = 3 * 60_000;

export type AutoResult = { rec: AutoRenown | null; scores: Record<string, number> };

async function scoresOf(campaignId: string) {
  return Object.fromEntries((await renownTracks(campaignId)).map((t) => [t.id, Number(t.fields.score) || 0]));
}

/**
 * Claim the run with a compare-and-set on the session's prep: only one request wins, whether the
 * record is missing or a stale "running" one. Returns the claimed record, or null when another won.
 */
async function claim(sessionId: string, was: AutoRenown | null, session: number): Promise<AutoRenown | null> {
  const rec: AutoRenown = { ...(was ?? { changes: [] }), at: new Date().toISOString(), session, state: "running" };
  return (await swap(sessionId, was, rec)) ? rec : null;
}

/**
 * Replace the record only if nobody changed it since `was` was read (its `at` stamp is the version).
 * Prep is re-read just before the write so other keys (attendance, taps, notes) saved meanwhile are
 * kept; a key-level conditional patch would need a new database function.
 */
async function swap(sessionId: string, was: AutoRenown | null, next: AutoRenown) {
  const { supabase } = await requireUser();
  const { data: cur, error: readError } = await supabase.from("sessions").select("prep").eq("id", sessionId).single();
  if (readError) throw new Error(readError.message);
  const prep = (cur.prep ?? {}) as Record<string, unknown>;
  let q = supabase.from("sessions").update({ prep: { ...prep, [KEY]: next } as unknown as NonNullable<Json> }).eq("id", sessionId);
  q = was ? q.eq("prep->renown_auto->>at", was.at) : q.is("prep->renown_auto", null);
  const { data, error } = await q.select("id");
  if (error) throw new Error(error.message);
  return !!data?.length;
}

/** Score change actually applied (scores are clamped to -10..10), split into steps of at most 5. */
async function move(trackId: string, by: number, note: string, consequenceId?: string) {
  const why = note.slice(0, 200);
  let moved = 0;
  let left = by;
  let first = true;
  while (left !== 0) {
    const step = Math.max(-5, Math.min(5, left));
    // Each save reports its own delta, so another writer's change to the track in between isn't counted.
    const r = await changeRenown({ trackId, by: step, note: why, ...(first && consequenceId ? { consequenceId } : {}) });
    moved += r.delta;
    left -= step;
    first = false;
  }
  if (by === 0 && consequenceId) await changeRenown({ trackId, by: 0, consequenceId });
  return moved;
}

/**
 * Run once per played session: settle consequences that say how renown moves, then ask the AI what
 * tonight's outcome taps and log did to each tracked faction. Every change is saved with its reason
 * as it lands, so a run cut off part way can be resumed without applying anything twice.
 */
export async function autoRenown(sessionIdRaw: string): Promise<AutoResult> {
  const sessionId = uuid.parse(sessionIdRaw);
  const s = await sessionFor(sessionId);
  const prep = (s.prep ?? {}) as Record<string, unknown>;
  const was = readAutoRenown(prep[KEY]);
  const fresh = was?.state === "running" && Date.now() - Date.parse(was.at) < STALE_MS;
  if (s.status !== "played" || was?.state === "done" || fresh) return { rec: was, scores: await scoresOf(s.campaign_id) };
  let rec = await claim(sessionId, was, s.number);
  if (!rec) {
    const again = await sessionFor(sessionId);
    return { rec: readAutoRenown(((again.prep ?? {}) as Record<string, unknown>)[KEY]), scores: await scoresOf(s.campaign_id) };
  }
  const save = async (next: AutoRenown) => {
    rec = next;
    await patchPrep(sessionId, { [KEY]: next });
  };

  const tracks = await renownTracks(s.campaign_id);
  const { supabase } = await requireUser();
  if (tracks.length) {
    // 1. Consequences that already say how renown moves. changeRenown marks each one handled,
    // so a resumed run skips the ones already applied.
    const { data: cons } = await supabase.from("entities").select("id, name, status, fields").eq("campaign_id", s.campaign_id).eq("type", "consequence").is("archived_at", null);
    const consequences: Consequence[] = (cons ?? []).map((c) => ({ id: c.id, name: c.name, status: c.status ?? "", fields: (c.fields ?? {}) as Record<string, string> }));
    for (const sug of suggestions(tracks, consequences)) {
      const got = await move(sug.track.id, Math.max(-5, Math.min(5, sug.by)), `after session ${s.number}: ${sug.consequence.name}`, sug.consequence.id);
      if (got) await save({ ...rec, changes: [...rec.changes, { id: crypto.randomUUID(), trackId: sug.track.id, name: sug.track.name, by: got, why: sug.consequence.name, state: "auto" }] });
    }

    // 2. What happened at the table, judged by the AI once; its answer is saved before any of it is applied.
    if (!rec.aiDone && !rec.pending) {
      const pending = await judge(s, prep, tracks, rec.changes);
      await save({ ...rec, ...(pending.length ? { pending } : { aiDone: true }) });
    }
    while (rec.pending?.length) {
      const [c, ...rest] = rec.pending;
      const got = await move(c.trackId, c.by, `after session ${s.number}: ${c.why.slice(0, 150)}`);
      await save({ ...rec, pending: rest.length ? rest : undefined, aiDone: !rest.length || undefined, changes: got ? [...rec.changes, { id: crypto.randomUUID(), ...c, by: got, state: "auto" }] : rec.changes });
    }
  }
  await save({ ...rec, state: "done", pending: undefined });
  revalidatePath(`/w/${s.worldId}`, "layout");
  return { rec, scores: await scoresOf(s.campaign_id) };
}

type Track = Awaited<ReturnType<typeof renownTracks>>[number];

/** Ask the AI which tracks tonight moved. Empty when AI is off or nothing was tapped or logged. */
async function judge(s: Awaited<ReturnType<typeof sessionFor>>, prep: Record<string, unknown>, tracks: Track[], already: AutoChange[]) {
  const { supabase } = await requireUser();
  const taps = readTaps(prep);
  const { data: events } = await supabase.from("session_events").select("kind, text").eq("session_id", s.id).order("created_at").limit(120);
  const log = (events ?? []).map((e) => `${e.kind}: ${e.text}`).filter((t) => t.length > 6);
  const ready = await featureReady("recap");
  if (!ready.ready || !(taps.length || log.length)) return [];
  const world = await dmWorld(s.worldId);
  if (!world) return [];
  const sources = await campaignSources(world.id, s.campaign_id);
  const brief = await briefFor(world, s.campaign_id, sources);
  const { data: blocks } = taps.length ? await supabase.from("entities").select("id, name").in("id", [...new Set(taps.map((t) => t.blockId))]) : { data: [] };
  const blockName = new Map((blocks ?? []).map((b) => [b.id, b.name]));
  const res = await runAi({
    feature: "recap",
    campaignId: s.campaign_id,
    brief,
    effort: "low",
    maxTokens: 1500,
    schema: judged,
    system: `After a session, decide how the party's renown with each tracked faction or region moved, from what happened at the table.
- Only move a track when something the party did tonight clearly helped, hurt, impressed or offended that group, or was seen by them. Most tracks don't move most nights.
- +1 or -1 for a normal deed, +2 or -2 only for something big and public. Never more.
- The reason names the deed, in under 15 words. Never invent events that aren't in the log.`,
    prompt: [
      `<tracked>\n${tracks.map((t) => `- ${t.name} (now ${Number(t.fields.score) || 0}, ${tierOf(Number(t.fields.score) || 0).label.toLowerCase()})`).join("\n")}\n</tracked>`,
      taps.length ? `<outcomes_tapped>\n${taps.map((t) => `- ${blockName.get(t.blockId) ?? "A block"}: ${t.outcome}${t.note ? ` (${t.note})` : ""}`).join("\n")}\n</outcomes_tapped>` : "",
      log.length ? `<table_log>\n${log.slice(-80).join("\n")}\n</table_log>` : "",
      already.length ? `<already_applied>\n${already.map((c) => `- ${c.name} ${c.by > 0 ? "+" : ""}${c.by}: ${c.why}`).join("\n")}\nDon't count these again.\n</already_applied>` : "",
      "Return only the tracks that moved.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  });
  // A failed call isn't "nothing moved": throw, so the run stays open and is tried again later.
  if (!res.ok) throw new Error("The AI couldn't judge tonight's renown. It will try again.");
  return res.data.changes
    .slice(0, 8)
    .map((c) => ({ t: tracks.find((x) => x.name.trim().toLowerCase() === c.track.trim().toLowerCase()), by: Math.max(-2, Math.min(2, Math.round(c.by))), why: c.why.slice(0, 200) }))
    .filter((c): c is { t: Track; by: number; why: string } => !!c.t && !!c.by)
    .map((c) => ({ trackId: c.t.id, name: c.t.name, by: c.by, why: c.why }));
}

/** Undo one automatic change, or Change it to another amount. The full difference is applied. */
export async function settleAutoRenown(input: { sessionId: string; changeId: string; to: number }): Promise<AutoResult> {
  const sessionId = uuid.parse(input.sessionId);
  const to = z.number().int().min(-5).max(5).parse(input.to);
  const s = await sessionFor(sessionId);
  const prep = (s.prep ?? {}) as Record<string, unknown>;
  const rec = readAutoRenown(prep[KEY]);
  const c = rec?.changes.find((x) => x.id === input.changeId);
  if (!rec || !c) throw new Error("That change isn't there anymore.");
  if (rec.state === "running") throw new Error("Renown is still updating. Try again in a moment.");
  const net = c.state === "undone" ? 0 : c.state === "changed" ? (c.now ?? c.by) : c.by;
  if (to === net) return { rec, scores: await scoresOf(s.campaign_id) };
  const withNow = (r: AutoRenown, now: number): AutoRenown => ({
    ...r,
    at: new Date().toISOString(),
    changes: r.changes.map((x) => (x.id === c.id ? { ...x, state: now === 0 ? "undone" : now === c.by ? "auto" : "changed", ...(now === 0 || now === c.by ? { now: undefined } : { now }) } : x)),
  });
  // Claim the change first (compare-and-set), so two tabs can't both apply the same Undo.
  let next = withNow(rec, to);
  if (!(await swap(sessionId, rec, next))) throw new Error("Someone just changed that. Reload to see it.");
  // What actually moved (a score at +10 can't go higher), so the record stays true for the next Undo.
  let got: number;
  try {
    got = await move(c.trackId, to - net, (to === 0 ? `undid: ${c.why}` : `changed to ${to > 0 ? "+" : ""}${to}: ${c.why}`).slice(0, 200));
  } catch (e) {
    // The score didn't move: put the record back so it doesn't claim a change that never happened.
    await swap(sessionId, next, { ...rec, at: new Date().toISOString() });
    throw e;
  }
  if (net + got !== to) {
    next = withNow(next, net + got);
    await patchPrep(sessionId, { [KEY]: next });
  }
  revalidatePath(`/w/${s.worldId}`, "layout");
  return { rec: next, scores: await scoresOf(s.campaign_id) };
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { campaignSources, dmCampaign } from "@/features/ai/data";
import { cleanTranscript, formatPieces, MAX_TRANSCRIPT, pieces } from "@/features/ai/transcript";
import { applyDebrief, saveDebrief } from "@/features/memory/actions";
import { readDebrief } from "@/features/memory/debrief";
import { patchPrep } from "@/features/sessions/patch-prep";
import { quickAdd, setField, tick } from "@/features/story/actions";
import { requireUser } from "@/features/worlds/data";
import type { Json } from "@/lib/supabase/types";
import { createGuided } from "@/features/create/actions";
import { cooldownNotes, isNewEntryType, newEntryKey, readAfter, readBlocks, readTaps, tapLines, type After, type Update, type Verdict } from "./after";

const uuid = z.uuid();

async function load(sessionId: string) {
  const id = uuid.parse(sessionId);
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("sessions").select("id, number, title, campaign_id, debrief, prep, recap, campaigns(world_id)").eq("id", id).single();
  if (error || !data) throw new Error(error?.message ?? "Session not found");
  const worldId = (data.campaigns as unknown as { world_id: string }).world_id;
  return { supabase, session: data, worldId, debrief: readDebrief(data.debrief), after: readAfter(readDebrief(data.debrief).after) };
}

async function store(sessionId: string, after: After, extra: Partial<ReturnType<typeof readDebrief>> = {}) {
  const { debrief } = await load(sessionId);
  await saveDebrief(sessionId, { ...debrief, ...extra, after: readAfter(after) as unknown as Record<string, unknown> });
}

/** Autosave the flow (step, cooldown, shelf picks). Update verdicts go through answerUpdate. */
export async function saveAfter(sessionId: string, after: After) {
  const cur = await load(sessionId);
  await store(sessionId, { ...readAfter(after), updates: cur.after.updates, extra: cur.after.extra });
  return { savedAt: new Date().toISOString() };
}

const updateSchema = z.discriminatedUnion("kind", [
  z.object({ key: z.string().max(80), kind: z.literal("appearance"), entityId: z.uuid(), name: z.string().max(200), type: z.string().max(40), role: z.string().max(20), note: z.string().max(300) }),
  z.object({ key: z.string().max(80), kind: z.literal("improvised"), entityId: z.uuid(), name: z.string().max(200), type: z.string().max(40) }),
  z.object({ key: z.string().max(80), kind: z.literal("secret"), entityId: z.uuid(), name: z.string().max(200), why: z.string().max(500) }),
  z.object({ key: z.string().max(80), kind: z.literal("clock"), entityId: z.uuid(), name: z.string().max(200), by: z.number().int().min(-6).max(6), why: z.string().max(500) }),
  z.object({ key: z.string().max(80), kind: z.literal("thread"), name: z.string().min(1).max(200), why: z.string().max(500) }),
  z.object({ key: z.string().max(80), kind: z.literal("new_entry"), name: z.string().min(1).max(200), type: z.enum(["npc", "location", "item", "faction"]), summary: z.string().max(300) }),
]);

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

/**
 * Answer one world update card. Accepting writes it to the world right away (secrets go to the
 * players' wiki, clocks tick, threads are created). Who-showed-up and improvised cards are
 * written when the flow finishes, through the M2 debrief.
 */
export async function answerUpdate(sessionId: string, raw: Update, verdict: Verdict) {
  const u = updateSchema.parse(raw);
  const v = z.enum(["accepted", "skipped"]).parse(verdict);
  const { supabase, session, worldId, debrief, after } = await load(sessionId);
  if (!(await dmCampaign(session.campaign_id))) throw new Error("Only the campaign's DM can do this.");
  if (after.updates[u.key] === "accepted" && v === "accepted") return { ok: true };

  const decisions = { ...debrief.decisions };
  const improvised = { ...debrief.improvised };
  if (u.kind === "appearance") decisions[u.entityId] = { ...decisions[u.entityId], status: v === "accepted" ? "approved" : "rejected" };
  if (u.kind === "improvised") improvised[u.entityId] = v === "accepted" ? "keep" : "discard";
  if (v === "accepted") {
    if (u.kind === "secret") {
      const { error } = await supabase.from("entities").update({ status: "revealed", visibility: "party" }).eq("id", u.entityId).eq("type", "secret");
      if (error) throw new Error(error.message);
      await setField(form({ id: u.entityId, key: "revealed_in", value: String(session.number) }));
    }
    if (u.kind === "clock") await tick(form({ id: u.entityId, by: String(u.by), reason: `Session ${session.number}${u.why ? `: ${u.why}` : ""}`.slice(0, 300) }));
    // "New in the world" (usage test pick): a DM-only entry with tonight's line as its summary.
    if (u.kind === "new_entry") {
      const made = await createGuided({ worldId, campaignId: session.campaign_id, type: u.type, name: u.name, summary: u.summary, fields: {} });
      if (!made.ok) throw new Error(made.error);
      await store(sessionId, { ...after, updates: { ...after.updates, [u.key]: v } });
      revalidatePath(`/w/${worldId}`, "layout");
      return { ok: true, id: made.id };
    }
    if (u.kind === "thread") await quickAdd(form({ worldId, campaignId: session.campaign_id, type: "thread", name: u.name, f_last_session: String(session.number) }));
  }
  await store(sessionId, { ...after, updates: { ...after.updates, [u.key]: v } }, { decisions, improvised });
  revalidatePath(`/w/${worldId}`, "layout");
  return { ok: true };
}

// ── AI recap from transcript + taps + cooldown ──

const SYSTEM = `You write the recap of a tabletop session and suggest world updates for the DM.
Sources, most trusted first: the DM's outcome taps per scene, the DM's cooldown notes, the table log, then the transcript (phone or laptop speech-to-text, so it has typos, crosstalk, rules talk and jokes; ignore everything that isn't the story).
Rules:
- Use only what the sources say happened. Never invent events, names or outcomes.
- Spell names the way the lists below do.
- The recap is for players who missed the session: short, plain sentences, past tense, no rules talk, no DM secrets unless a secret was clearly revealed to the players.
- Only suggest a secret, clock or thread when the sources clearly support it, and say why in one short sentence.
- Use the ids exactly as given. Leave a list empty when nothing fits.`;

const recapSchema = z.object({
  recap: z.object({
    where: z.string().describe("One sentence: where the party started."),
    happened: z.string().describe("Two to five sentences: the things that mattered most, in order."),
    now: z.string().describe("One or two sentences: where it ended and the open question."),
  }),
  secrets: z.array(z.object({ id: z.string(), why: z.string() })).describe("Secrets from the list that the players clearly learned tonight."),
  clocks: z.array(z.object({ id: z.string(), by: z.number().int(), why: z.string() })).describe("Clocks from the list that should move, and by how many segments (usually 1)."),
  threads: z.array(z.object({ name: z.string(), why: z.string() })).describe("New open questions the players now care about, phrased as a question. Not already in the thread list."),
  new_entries: z
    .array(z.object({ name: z.string(), type: z.enum(["npc", "location", "item", "faction"]), summary: z.string() }))
    .describe("People, places, items and groups that were named tonight and are NOT in the known names list: names made up at the table. Summary: one sentence on who or what it is, from the sources only. Leave out the player characters and anything unnamed."),
});

const draftInput = z.object({ sessionId: z.uuid(), transcript: z.string().max(MAX_TRANSCRIPT * 2).optional(), after: z.unknown().optional() });

export type RecapDraft = { ok: true; recap: string; added: Update[]; cost: number } | { ok: false; error: string };

/** Draft the recap with AI and add its world update suggestions to the cards. The recap is not saved here. */
export async function draftAfterRecap(raw: z.input<typeof draftInput>): Promise<RecapDraft> {
  const p = draftInput.safeParse(raw);
  if (!p.success) return { ok: false, error: "That transcript couldn't be read." };
  const loaded = await load(p.data.sessionId);
  const { session, worldId } = loaded;
  const campaign = await dmCampaign(session.campaign_id);
  if (!campaign) return { ok: false, error: "Only the campaign's DM can do this." };
  // Use the cooldown on screen, not the last autosave (it may be up to a second behind).
  const after = p.data.after ? { ...loaded.after, step: readAfter(p.data.after).step, cooldown: readAfter(p.data.after).cooldown, shelf: readAfter(p.data.after).shelf } : loaded.after;

  const sources = await campaignSources(worldId, session.campaign_id);
  const names = new Map(sources.entities.map((e) => [e.id, e.name]));
  const pcs = sources.entities.filter((e) => e.type === "pc");
  const taps = tapLines(readTaps(session.prep), names);
  const cool = cooldownNotes(after.cooldown, pcs);
  const log = sources.events.filter((e) => e.session_id === session.id).map((e) => `${e.kind}: ${e.text}`);
  const text = p.data.transcript ? cleanTranscript(p.data.transcript) : "";
  if (!taps.length && !cool.length && !log.length && text.length < 200) return { ok: false, error: "There's nothing to recap yet. Add a transcript, a few cooldown notes, or outcome taps in Run." };
  if (text.length > MAX_TRANSCRIPT) return { ok: false, error: `That transcript is over ${MAX_TRANSCRIPT.toLocaleString()} characters. Trim the start and end.` };

  const secrets = sources.entities.filter((e) => e.type === "secret" && e.status !== "revealed");
  const clocks = sources.entities.filter((e) => e.type === "clock" && e.status !== "full");
  const threads = sources.entities.filter((e) => e.type === "thread");
  const blocks = readBlocks(session.prep);
  const list = (rows: { id: string; name: string }[], extra: (r: (typeof sources.entities)[number]) => string = () => "") =>
    rows.length ? rows.map((r) => `${r.id} · ${r.name}${extra(r as (typeof sources.entities)[number])}`).join("\n") : "(none)";

  const res = await runAi({
    feature: "recap",
    campaignId: session.campaign_id,
    system: SYSTEM,
    prompt: [
      `Campaign: ${campaign.name}. Session ${session.number}${session.title ? `: ${session.title}` : ""}.`,
      `Player characters: ${pcs.map((e) => e.name).join(", ") || "(none)"}`,
      `Tonight's blocks, in plan order: ${blocks.order.map((id) => names.get(id) ?? "").filter(Boolean).join("; ") || "(none)"}`,
      `Outcome taps (scene → outcome):\n${taps.join("\n") || "(none)"}`,
      `Cooldown notes:\n${cool.join("\n") || "(none)"}`,
      `Table log:\n${log.join("\n") || "(none)"}`,
      `Secrets not yet revealed (id · name):\n${list(secrets, (e) => (e.summary ? ` · ${e.summary}` : ""))}`,
      `Clocks (id · name · filled):\n${list(clocks, (e) => ` · ${e.fields.filled ?? "0"}/${e.fields.segments ?? "?"}`)}`,
      `Threads already tracked:\n${threads.map((t) => t.name).join("\n") || "(none)"}`,
      `Known names (already in the wiki):\n${sources.entities.map((e) => e.name).slice(0, 400).join("; ") || "(none)"}`,
      text ? `<transcript>\n${formatPieces(pieces(text))}\n</transcript>` : "No transcript this time.",
    ].join("\n\n"),
    schema: recapSchema,
    effort: "medium",
    maxTokens: 8000,
    timeoutMs: 270_000,
  });
  if (!res.ok) return res;

  const ids = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));
  const okSecret = ids(secrets);
  const okClock = ids(clocks);
  const known = new Set(sources.entities.map((e) => e.name.trim().toLowerCase()));
  const extra: Update[] = [
    ...res.data.secrets.filter((s) => okSecret.has(s.id)).map((s): Update => ({ key: `secret:${s.id}`, kind: "secret", entityId: s.id, name: names.get(s.id)!, why: s.why.slice(0, 500) })),
    ...res.data.clocks.filter((c) => okClock.has(c.id) && c.by !== 0).map((c): Update => ({ key: `clock:${c.id}`, kind: "clock", entityId: c.id, name: names.get(c.id)!, by: Math.max(-6, Math.min(6, c.by)), why: c.why.slice(0, 500) })),
    ...(res.data.new_entries ?? [])
      .filter((e) => e.name.trim() && isNewEntryType(e.type) && !known.has(e.name.trim().toLowerCase()))
      .slice(0, 8)
      .map((e): Update => ({ key: newEntryKey(e.type, e.name), kind: "new_entry", name: e.name.trim().slice(0, 200), type: e.type, summary: e.summary.trim().slice(0, 300) })),
    ...res.data.threads.filter((t) => t.name.trim()).slice(0, 5).map((t, n): Update => ({ key: `thread:ai-${n}-${t.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`, kind: "thread", name: t.name.trim().slice(0, 200), why: t.why.slice(0, 500) })),
  ];
  const have = new Set(after.extra.map((u) => u.key));
  // One card per key, even when the AI names the same thing twice.
  const added = extra.filter((u) => !have.has(u.key) && (have.add(u.key), true));
  await store(p.data.sessionId, { ...after, extra: [...after.extra, ...added] });
  const r = res.data.recap;
  const recap = [`**Where we were.** ${r.where}`, `**What happened.** ${r.happened}`, `**Where we are now.** ${r.now}`].join("\n\n");
  return { ok: true, recap, added, cost: res.cost };
}

/**
 * Last step: write who showed up and the improvised keeps (M2 debrief), send picked threads to
 * next session's prep, and put picked unused blocks on next session's spare list.
 */
export async function finishAfter(sessionId: string, after: After) {
  await saveAfter(sessionId, after);
  const { session, debrief, after: a } = await load(sessionId);
  const threadSeeds = Object.entries(a.shelf).filter(([k, v]) => k.startsWith("thread:") && v === "next").map(([k]) => k.slice(7));
  let seeds = debrief.seeds;
  if (threadSeeds.length) {
    const { supabase } = await requireUser();
    const { data } = await supabase.from("entities").select("id, name").in("id", threadSeeds);
    seeds = [...new Set([...seeds, ...(data ?? []).map((t) => `Bring back: ${t.name}`)])];
  }
  const done = await applyDebrief(sessionId, { ...debrief, seeds });

  const blockIds = Object.entries(a.shelf).filter(([k, v]) => k.startsWith("block:") && v === "next").map(([k]) => k.slice(6));
  if (blockIds.length) {
    const { supabase } = await requireUser();
    const { data: next } = await supabase.from("sessions").select("id, prep").eq("campaign_id", session.campaign_id).gt("number", session.number).order("number").limit(1).maybeSingle();
    if (next) {
      const b = (next.prep && typeof next.prep === "object" && !Array.isArray(next.prep) ? (next.prep as Record<string, unknown>).blocks : null) as Record<string, unknown> | null;
      const cur = readBlocks(next.prep);
      const spares = [...new Set([...cur.spares, ...blockIds.filter((id) => !cur.order.includes(id))])];
      await patchPrep(next.id, { blocks: { ...(b ?? {}), order: cur.order, spares } as unknown as Json });
    }
  }
  revalidatePath(`/w/${done.worldId}`, "layout");
  return { ok: true, href: `${done.base}/remember` };
}

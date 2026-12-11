// Prep logic (F-04.02, F-04.03, F-03.03, F-03.04). Pure, so it is unit-tested.
import { readSpotlight, readStart, readTurn, type SpotPick, type StartPlan, type TurnPlan } from "./plan";

export type PrepItem = { id: string; text: string; done: boolean };
export type PrepSection = { key: string; title: string; hint: string; hidden?: boolean; items: PrepItem[] };
export type Prep = {
  sections: PrepSection[];
  /** In-world clock, minutes since day 1 at 00:00 (T-05.01.05). */
  clock?: number;
  /** Time spent prepping this session, in seconds (T-04.03.04). */
  prepSeconds?: number;
  /** Steps marked done with "Done, next" (Carter, Dec 7: no tick-each-item checklist). */
  done?: string[];
  /** The PCs step: who gets the spotlight tonight, and how. */
  spotlight?: SpotPick[];
  /** World turn step: how far each tracked thing moves, and what's new. */
  turn?: TurnPlan;
  /** Strong start step: the opening's five answers. Its read-aloud lives on the first block. */
  start?: StartPlan;
  /** Tonight's blocks in play order, spares and Deepen marks (Stage 3; Run and After read it). */
  blocks?: PrepBlocks;
  /** Who is at the table, by PC id (T-04.01.02). PCs not listed haven't been marked yet. */
  attendance?: Attendance;
  /** Planned end of play, minutes after local midnight (T-05.10.01). */
  plannedEnd?: number;
  /** Break reminder interval in minutes; 0 turns it off (T-05.10.02). */
  breakEvery?: number;
  /** Session timer paused since this time, in minutes since 1970 (Carter, #140). */
  pausedAt?: number;
  /** Minutes the session timer has spent paused, before the current pause. */
  pausedMinutes?: number;
};

export const PRESENCE = ["present", "late", "absent"] as const;
export type Presence = (typeof PRESENCE)[number];
export type Attendance = Record<string, Presence>;

/** Keep only well-formed entries: uuid-ish keys, known values, at most 20 PCs. */
export function readAttendance(raw: unknown): Attendance {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Attendance = {};
  for (const [k, v] of Object.entries(raw).slice(0, 20)) if (/^[0-9a-f-]{36}$/.test(k) && PRESENCE.includes(v as Presence)) out[k] = v as Presence;
  return out;
}

/** PCs marked absent or late, in party order, for prep and recap notes. */
export function missing(attendance: Attendance | undefined, pcs: { id: string; name: string }[]) {
  const a = attendance ?? {};
  return { absent: pcs.filter((p) => a[p.id] === "absent"), late: pcs.filter((p) => a[p.id] === "late") };
}

/**
 * Prep in three passes (flows workshop, Carter Dec 6; reworked from his Dec 7 notes): Ready to play,
 * Build it, Lock in. Tonight is built from blocks (features/blocks). Eight steps; no free checklist
 * steps beside them. Older sections (secrets, NPC cards, situations, places, encounters, idea shelf)
 * are FOLDED: still filled by Add, intake and the AI, shown as reference beside the step they feed.
 */
export const DEFAULT_SECTIONS: Omit<PrepSection, "items">[] = [
  { key: "look_back", title: "Look back", hint: "What happened last time and what the PCs changed" },
  { key: "characters", title: "The PCs", hint: "Who gets the spotlight tonight" },
  { key: "world_turn", title: "World turn", hint: "What moved in the world since last time" },
  { key: "blocks", title: "Plan tonight", hint: "Tonight's blocks, in play order" },
  { key: "strong_start", title: "Strong start", hint: "The opening that drops them straight into the story" },
  { key: "deepen", title: "Develop blocks", hint: "Each block, one part at a time" },
  { key: "freeze_kit", title: "Spares", hint: "A spare block or two for when they go off the map" },
  { key: "review", title: "Rehearse aloud", hint: "Say the strong start and the big lines out loud once" },
];

/** Older sections, kept as notes: shown beside the step they feed, never as steps. */
export const FOLDED_SECTIONS: Omit<PrepSection, "items">[] = [
  { key: "secrets", title: "Secrets and clues", hint: "One-line secrets that can land anywhere" },
  { key: "npcs", title: "NPC notes", hint: "What NPCs want and how they sound" },
  { key: "idea_shelf", title: "From the idea shelf", hint: "Parked ideas and player requests" },
  { key: "scenes", title: "Situations", hint: "Situations worth a block tonight" },
  { key: "locations", title: "Places", hint: "Places and what they look like" },
  { key: "monsters", title: "Encounters and rewards", hint: "Monsters and rewards from older notes" },
];
/** Old name, still imported by start-campaign and intake tests. */
export const LEGACY_SECTIONS = FOLDED_SECTIONS;
const FOLDED_KEYS = new Set(FOLDED_SECTIONS.map((s) => s.key));
export const isLegacy = (key: string) => FOLDED_KEYS.has(key);
export const isFolded = isLegacy;

/** Which folded notes show beside which step. */
export const FOLDED_FOR: Record<string, string[]> = {
  blocks: ["scenes", "idea_shelf"],
  strong_start: ["scenes"],
  deepen: ["locations", "monsters", "npcs", "secrets"],
  freeze_kit: ["npcs"],
};

export type Pass = { key: string; title: string; blurb: string; steps: string[] };

/** The three passes, in order. Steps not listed (session zero, seeds) sit before them. */
export const PASSES: Pass[] = [
  { key: "play", title: "Ready to play", blurb: "About 20 minutes. Do this first and you can run the session.", steps: ["look_back", "characters", "world_turn", "blocks"] },
  { key: "build", title: "Build it", blurb: "When time allows. The strong start, then each block.", steps: ["strong_start", "deepen"] },
  { key: "lock", title: "Lock in", blurb: "About 10 minutes, the day of the game.", steps: ["freeze_kit", "review"] },
];
export const passOf = (key: string) => PASSES.find((p) => p.steps.includes(key));
export const passMinutes = (pass: Pass) => pass.steps.reduce((n, k) => n + stepMinutes(k), 0);

/** The block fields Develop writes (all on the block's template), with the label each has on its own. */
export const DEEPEN_FIELDS: { key: string; label: string; hint: string }[] = [
  { key: "arrival", label: "Arriving", hint: "Where it happens, and what they notice first: one sight, one sound, one smell." },
  { key: "situation", label: "What's going on", hint: "What is already happening here, who wants what, and what happens if the PCs do nothing." },
  { key: "read_aloud", label: "Read aloud", hint: "Up to 4 sentences. End where the players react; never say what they feel or do." },
  { key: "scene", label: "Sections and map", hint: "The areas the party moves through, what they see in each, and who and what is there." },
  { key: "look_closer", label: "Look closer", hint: "One detail per line: Perception DC 13: what they find." },
  { key: "cast", label: "Who's here", hint: "One per line: @[NPC]: what they want, what makes them say yes, how they sound." },
  { key: "npc_lines", label: "NPC lines", hint: "One per line. @[NPC]: line" },
  { key: "secret", label: "Secret or lore tie", hint: "What this block can reveal, and how it ties to your world" },
  { key: "tension", label: "Tension", hint: "A clock, a rival or a cost that makes it urgent" },
  { key: "leads", label: "Leads", hint: "3 ways the players learn where to go next: an NPC, an event, a sense or a check." },
  { key: "stall", label: "If things stall", hint: "Something that happens if the players stall, and pushes the story on." },
  { key: "reward", label: "Rewards", hint: "One per line: On defeated foes: 3 gp each" },
  { key: "handout", label: "Handout or puzzle", hint: "A note, map, riddle or prop to hand the players" },
  { key: "foes", label: "Foes", hint: "One group per line: 4 × Goblin Warrior — tactics" },
];

/** One screen of Develop blocks (Carter's pick A, one part per screen). */
export type DevelopPart = { key: string; label: string; hint: string; fields: string[]; onlyFor?: string[] };

/** Develop's parts in order. Foes only for blocks that fight. */
export const DEVELOP_PARTS: DevelopPart[] = [
  { key: "where", label: "Where", hint: "Where it happens and what they notice as they arrive.", fields: ["arrival"] },
  { key: "situation", label: "What's going on", hint: "What is already happening when the PCs get there.", fields: ["situation"] },
  { key: "read_aloud", label: "Read aloud", hint: "Up to 4 sentences. End where the players react.", fields: ["read_aloud"] },
  // Scene-like blocks (#400): sections to move through, NPC and object cards, and a top-down map.
  { key: "sections", label: "Sections and map", hint: "Split the place into 2 to 4 areas. Each says what the players can see, and who and what is there. The map keeps everyone in the same spot all night.", fields: ["scene"] },
  { key: "look_closer", label: "Look closer", hint: "What a search, a perceptive eye or a spell can find, each with its DC.", fields: ["look_closer"] },
  { key: "people", label: "People", hint: "Who's here, what they want, how they sound, and their big-moment lines.", fields: ["cast", "npc_lines"] },
  { key: "secret", label: "Secret or lore tie", hint: "What this block can reveal, and how it ties to your world.", fields: ["secret"] },
  { key: "tension", label: "Tension", hint: "A clock, a rival or a cost that makes it urgent.", fields: ["tension"] },
  // Guided Run (#464): clues that lead without railroading, and a push for when the table stalls.
  { key: "leads", label: "Leads", hint: "Three ways the players can learn where to go next, without forcing it: someone tells them, something happens, or they notice it. Then what happens if they stall.", fields: ["leads", "stall"] },
  { key: "rewards", label: "Rewards", hint: "As many as fit the story, in any slot.", fields: ["reward"] },
  { key: "handout", label: "Handout or puzzle", hint: "A note, map, riddle or prop to hand the players.", fields: ["handout"] },
  { key: "foes", label: "Foes", hint: "Who they fight, how many, and how they fight.", fields: ["foes"], onlyFor: ["fight", "chase", "heist or sneak"] },
];

/** Develop's parts for one block type. */
export const partsFor = (type?: string) => DEVELOP_PARTS.filter((p) => !p.onlyFor || p.onlyFor.includes(type ?? ""));

/** Marks saved before parts (field keys) that now name a part. */
const OLD_MARKS: Record<string, string> = { npc_lines: "people", reward: "rewards" };
const PART_KEYS = new Set(DEVELOP_PARTS.map((p) => p.key));

/** Tonight's blocks: entity ids in play order, spares for the freeze kit, and Deepen items marked done without text. */
export type PrepBlocks = {
  order: string[];
  spares: string[];
  deepen?: Record<string, string[]>;
  /** How long we play tonight, in hours (session shape). */
  hours?: number;
  /** Lines set aside in Develop (note #399), by "<blockId>.<field>": off the block, kept to put back. */
  aside?: Record<string, string[]>;
  /** Unsaved handout drafts in Develop (card #451), by "<blockId>.<type key or own>": each type keeps its own. */
  handoutDrafts?: Record<string, string>;
};

const ASIDE_KEY = /^[0-9a-f-]{36}\.(look_closer|reward)$/;
const DRAFT_KEY = /^[0-9a-f-]{36}\.[a-z_]{1,24}$/;
/** A draft can be as long as the block's whole Handout field (HANDOUTS_MAX in blocks/catalog), so none is cut on save. */
export const HANDOUT_DRAFT_MAX = 16_000;

const ID = /^[0-9a-f-]{36}$/;
/** Keep only well-formed block lists: uuid ids, at most 12 tonight and 4 spares, no repeats. */
export function readPrepBlocks(raw: unknown): PrepBlocks | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const ids = (v: unknown, max: number) => [...new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && ID.test(x)) : [])].slice(0, max);
  const order = ids(r.order, 12);
  const spares = ids(r.spares, 4).filter((x) => !order.includes(x));
  const deepen: Record<string, string[]> = {};
  if (r.deepen && typeof r.deepen === "object" && !Array.isArray(r.deepen))
    for (const [k, v] of Object.entries(r.deepen).slice(0, 20))
      if (ID.test(k) && Array.isArray(v)) {
        const done = [...new Set(v.filter((x): x is string => typeof x === "string").map((x) => OLD_MARKS[x] ?? x).filter((x) => PART_KEYS.has(x)))];
        if (done.length) deepen[k] = done;
      }
  const hours = typeof r.hours === "number" && Number.isFinite(r.hours) && r.hours >= 1 && r.hours <= 12 ? Math.round(r.hours * 2) / 2 : undefined;
  const aside: Record<string, string[]> = {};
  if (r.aside && typeof r.aside === "object" && !Array.isArray(r.aside))
    for (const [k, v] of Object.entries(r.aside).slice(0, 40))
      if (ASIDE_KEY.test(k) && Array.isArray(v)) {
        const keep = v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.slice(0, 2000)).slice(0, 20);
        if (keep.length) aside[k] = keep;
      }
  const handoutDrafts: Record<string, string> = {};
  if (r.handoutDrafts && typeof r.handoutDrafts === "object" && !Array.isArray(r.handoutDrafts))
    // Only tonight's blocks and spares keep drafts, so the cap (16 blocks × every type, "own" and "current") is never hit.
    for (const [k, v] of Object.entries(r.handoutDrafts))
      if (DRAFT_KEY.test(k) && (order.includes(k.slice(0, 36)) || spares.includes(k.slice(0, 36))) && typeof v === "string" && v.trim() && Object.keys(handoutDrafts).length < 16 * 14)
        handoutDrafts[k] = v.slice(0, HANDOUT_DRAFT_MAX);
  return {
    order,
    spares,
    ...(Object.keys(deepen).length ? { deepen } : {}),
    ...(hours ? { hours } : {}),
    ...(Object.keys(aside).length ? { aside } : {}),
    ...(Object.keys(handoutDrafts).length ? { handoutDrafts } : {}),
  };
}

/** Block fields by block id, open and DM-only together, so Deepen can tell what's written. */
export type BlockFieldMap = Record<string, Record<string, string>>;

/** Develop parts done for one block: any of its fields written, or marked done (skipped) without writing. */
export function deepenDone(prep: Pick<Prep, "blocks">, id: string, fields?: BlockFieldMap) {
  const marked = new Set(prep.blocks?.deepen?.[id] ?? []);
  const f = fields?.[id] ?? {};
  const parts = partsFor(f.block_type);
  const done = parts.filter((p) => marked.has(p.key) || p.fields.some((k) => !!f[k]?.trim())).map((p) => p.key);
  return { done, total: parts.length };
}

/** Least blocks for "Pick tonight's blocks" to count as ready (the flow asks for 3 to 5). */
export const MIN_BLOCKS = 3;

/** Whether a step is ready. Blocks, Develop and Spares count their own way; the rest when marked done. */
export function sectionReady(s: PrepSection, prep: Pick<Prep, "blocks" | "done">, fields?: BlockFieldMap) {
  if (s.hidden) return false;
  const order = prep.blocks?.order ?? [];
  if (s.key === "blocks") return order.length >= MIN_BLOCKS;
  if (s.key === "deepen") return order.length > 0 && order.every((id) => { const d = deepenDone(prep, id, fields); return d.done.length === d.total; });
  if (s.key === "freeze_kit") return (prep.blocks?.spares.length ?? 0) > 0;
  // Only the step's Done mark counts (Carter, Dec 7: no ticking), so "Not done yet" always reopens it.
  return !!prep.done?.includes(s.key);
}

/** Parts of a step for the chunked progress bar: total chunks and how many are done. */
export function stepParts(s: PrepSection, prep: Pick<Prep, "blocks" | "done">, fields?: BlockFieldMap) {
  const order = prep.blocks?.order ?? [];
  if (s.key === "blocks") return { total: Math.max(MIN_BLOCKS, order.length), done: order.length };
  if (s.key === "deepen") {
    if (!order.length) return { total: partsFor().length, done: 0 };
    return order.reduce((acc, id) => { const d = deepenDone(prep, id, fields); return { total: acc.total + d.total, done: acc.done + d.done.length }; }, { total: 0, done: 0 });
  }
  if (s.key === "freeze_kit") return { total: 2, done: Math.min(2, prep.blocks?.spares.length ?? 0) };
  return { total: 1, done: sectionReady(s, prep, fields) ? 1 : 0 };
}

/** Steps the prep page lists: everything but the folded note sections. */
export const shownSections = (sections: PrepSection[]) => sections.filter((s) => !isLegacy(s.key));

/** Total prep time the three passes add up to. */
export const PREP_GOAL_MINUTES = 65;

export type StepGuide = { minutes: number; how: string[] };

/** Time budget and how-to for each step (folded notes budget 0; the AI reads their how-to too). */
export const STEP_GUIDE: Record<string, StepGuide> = {
  look_back: { minutes: 4, how: ["Read last time on the right.", "Note what the PCs changed and which threads are still open."] },
  characters: { minutes: 5, how: ["Pick 1 or 2 PCs for the spotlight, usually whoever waited longest.", "Note the moment you want for them tonight."] },
  world_turn: { minutes: 5, how: ["Each active faction moves one goal forward.", "Moves that hit the PCs can become a block."] },
  blocks: { minutes: 6, how: ["Pick 3 to 5 blocks and put them in play order.", "Mix the jobs: a hook, an obstacle or two, a reveal, a showdown or a breather."] },
  strong_start: { minutes: 5, how: ["Open where something is already happening.", "Tie it to last session or a spotlight PC, and give the players a choice in the first two minutes."] },
  deepen: { minutes: 30, how: ["Go block by block. Fill what helps you most at the table; skip the rest.", "Everything saves to the block, so it's there in Run and when you reuse it."] },
  freeze_kit: { minutes: 5, how: ["Pick 1 or 2 spare blocks you could drop in anywhere. Run can reskin them on the spot."] },
  review: { minutes: 5, how: ["Say the strong start's read-aloud out loud once.", "Say each big NPC line out loud. Change any line that sounds stiff."] },
  secrets: { minutes: 0, how: ["One sentence each. They land wherever the players go.", "Anything the players must learn gets three clues."] },
  npcs: { minutes: 0, how: ["What each NPC wants, what makes them say yes or no, how they sound, and their first line."] },
  idea_shelf: { minutes: 0, how: ["Ideas pulled from your Inbox. Turn one into a block."] },
  scenes: { minutes: 0, how: ["Situations that could become tonight's blocks."] },
  locations: { minutes: 0, how: ["Places and what they look like. A block's Where and Read-aloud hold these now."] },
  monsters: { minutes: 0, how: ["Use compendium names so stat blocks open in the cockpit. A Fight block's Monsters field holds these now."] },
};

/** Minutes budgeted for a step (0 for extra steps such as session zero or debrief seeds). */
export const stepMinutes = (key: string) => STEP_GUIDE[key]?.minutes ?? 0;

/**
 * Where prep should be by now: minutes budgeted for the steps before the open one, against
 * minutes spent. Positive means behind. Only steps in the guide count.
 */
export function pace(sections: Pick<PrepSection, "key" | "hidden">[], openIndex: number, spentMinutes: number) {
  const before = sections.slice(0, openIndex).filter((s) => !s.hidden).reduce((n, s) => n + stepMinutes(s.key), 0);
  const thisStep = sections[openIndex] ? stepMinutes(sections[openIndex].key) : 0;
  const behind = spentMinutes - (before + thisStep);
  return { behind: Math.max(0, behind), ahead: Math.max(0, before - spentMinutes) };
}

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

/** Read a stored prep document, filling in any missing default sections. */
export function readPrep(raw: unknown): Prep {
  const stored = (raw && typeof raw === "object" && Array.isArray((raw as Prep).sections) ? (raw as Prep).sections : []) as PrepSection[];
  const byKey = new Map(stored.map((s) => [s.key, s]));
  const sections: PrepSection[] = [...DEFAULT_SECTIONS, ...FOLDED_SECTIONS].map((d) => {
    const s = byKey.get(d.key);
    // The 8 steps can't be hidden any more (no Show control), so an old hide flag is dropped.
    return { ...d, hidden: DEFAULT_SECTIONS.some((x) => x.key === d.key) ? undefined : s?.hidden, items: cleanItems(s?.items) };
  });
  // The old 8-step sheet had Rewards on its own; it now lives in "Encounters and rewards".
  const rewards = byKey.get("rewards");
  if (rewards) sections.find((s) => s.key === "monsters")!.items.push(...cleanItems(rewards.items));
  for (const s of stored) if (s.key !== "rewards" && !DEFAULT_SECTIONS.some((d) => d.key === s.key) && !isLegacy(s.key)) sections.push({ ...s, items: cleanItems(s.items) });
  // Debrief "next time" seeds (M2) sit on top, where Carter starts reading.
  const seeds = sections.findIndex((s) => s.key === "seeds");
  if (seeds > 0) sections.unshift(...sections.splice(seeds, 1));
  const meta = (raw && typeof raw === "object" ? raw : {}) as Partial<Prep>;
  const blocks = readPrepBlocks(meta.blocks);
  return {
    sections,
    ...(blocks ? { blocks } : {}),
    ...(readDone(meta.done).length ? { done: readDone(meta.done) } : {}),
    ...(readSpotlight(meta.spotlight).length ? { spotlight: readSpotlight(meta.spotlight) } : {}),
    ...(readTurn(meta.turn) ? { turn: readTurn(meta.turn) } : {}),
    ...(readStart(meta.start) ? { start: readStart(meta.start) } : {}),
    ...(isCount(meta.clock) ? { clock: Math.floor(meta.clock) } : {}),
    ...(isCount(meta.prepSeconds) ? { prepSeconds: Math.floor(meta.prepSeconds) } : {}),
    ...(Object.keys(readAttendance(meta.attendance)).length ? { attendance: readAttendance(meta.attendance) } : {}),
    ...(isCount(meta.plannedEnd) && meta.plannedEnd < 1440 ? { plannedEnd: Math.floor(meta.plannedEnd) } : {}),
    ...(isCount(meta.breakEvery) ? { breakEvery: Math.floor(meta.breakEvery) } : {}),
    ...(isCount(meta.pausedAt) ? { pausedAt: Math.floor(meta.pausedAt) } : {}),
    ...(isCount(meta.pausedMinutes) ? { pausedMinutes: Math.floor(meta.pausedMinutes) } : {}),
  };
}

function readDone(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z_0-9]{1,40}$/.test(x)))].slice(0, 40) : [];
}

function isCount(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 1e9;
}

/** Where a new in-world clock starts: day 1, 8 in the morning. */
export const CLOCK_START = 8 * 60;

/** Advance buttons for the in-world clock, in minutes. */
export const CLOCK_STEPS: { label: string; minutes: number }[] = [
  { label: "+10 min", minutes: 10 },
  { label: "+1 hour", minutes: 60 },
  { label: "+8 h rest", minutes: 8 * 60 },
  { label: "+1 day", minutes: 24 * 60 },
];

/** "Day 3 · 14:20 · afternoon" for a clock in minutes. */
export function formatClock(minutes: number) {
  const m = Math.max(0, Math.floor(minutes));
  const day = Math.floor(m / 1440) + 1;
  const hour = Math.floor((m % 1440) / 60);
  const min = m % 60;
  const part = hour < 5 ? "night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : hour < 21 ? "evening" : "night";
  return { day, time: `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`, part };
}

/** "1:05:09" or "12:04" for a duration in seconds. */
export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function cleanItems(items: unknown): PrepItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i): i is PrepItem => !!i && typeof i === "object" && typeof (i as PrepItem).text === "string")
    .map((i, n) => ({ id: String(i.id || `item-${n}`), text: i.text.slice(0, 2000), done: Boolean(i.done) }));
}

export type StoryRow = {
  id: string;
  name: string;
  type: string;
  status: string;
  summary: string;
  fields: Record<string, string>;
};

export type ThreadView = StoryRow & { lastSession: number | null; sessionsAgo: number | null; stale: boolean };

/** Threads with staleness: untouched for `staleAfter` sessions (default 3) is stale. */
export function threadStatus(threads: StoryRow[], currentNumber: number, staleAfter = 3): ThreadView[] {
  return threads
    .filter((t) => t.type === "thread")
    .map((t) => {
      const n = Number(t.fields.last_session);
      const lastSession = Number.isFinite(n) && t.fields.last_session ? n : null;
      const sessionsAgo = lastSession === null ? null : Math.max(0, currentNumber - lastSession);
      const live = !["resolved", "dropped"].includes(t.status);
      return { ...t, lastSession, sessionsAgo, stale: live && (sessionsAgo === null ? currentNumber > staleAfter : sessionsAgo >= staleAfter) };
    });
}

export type SecretView = StoryRow & { importance: number; clues: { found: number; total: number } };

/**
 * Unrevealed secrets to carry into the next prep (T-03.04.04): most important first,
 * then hinted before hidden, then the ones with fewest clues found. Default 10.
 */
export function carryForwardSecrets(rows: StoryRow[], limit = 10): SecretView[] {
  const clues = rows.filter((r) => r.type === "clue");
  return rows
    .filter((r) => r.type === "secret" && r.status !== "revealed")
    .map((s) => {
      const mine = clues.filter((c) => c.fields.secret === s.id);
      return {
        ...s,
        importance: Number(s.fields.importance) || 1,
        clues: { found: mine.filter((c) => c.status === "found").length, total: mine.length },
      };
    })
    .sort(
      (a, b) =>
        b.importance - a.importance ||
        Number(b.status === "hinted") - Number(a.status === "hinted") ||
        a.clues.found - b.clues.found ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit);
}

/** Seed a new prep from the story so Carter starts with something (no typing). */
export function seedPrep(prep: Prep, secrets: SecretView[], pcs: { id: string; name: string }[], lastNotes: { text: string }[] = []): Prep {
  const next = readPrep(prep);
  const has = (key: string) => next.sections.find((s) => s.key === key)!;
  // Look back starts from last session's notes and moments (the newest 8).
  const look = has("look_back");
  if (look && look.items.length === 0) look.items = lastNotes.slice(-8).map((n, i) => ({ id: `last-${i}`, text: n.text.slice(0, 2000), done: false }));
  const secretSec = has("secrets");
  if (secretSec.items.length === 0)
    secretSec.items = secrets.map((s) => ({ id: `secret-${s.id}`, text: `@[${s.name}](${s.id})`, done: false }));
  void pcs; // The PCs step reads the party itself; no PC lines to tick (Carter, Dec 7).
  return next;
}

/** A session's prep as its prep page shows it: secrets carried forward, active PCs listed. */
/** Session 1 has no last time: its first step is "Where things stand" (usage test pick, Dec 10). */
export const FIRST_LOOK = { title: "Where things stand", hint: "How the world looks as play opens: who wants what, and what is already moving" };
const FIRST_LOOK_GUIDE: StepGuide = {
  minutes: 4,
  how: ["Nothing has been played yet. Note 2 or 3 things already in motion as the campaign opens.", "Use the pitch and start situation; each line is something you can say or show at the start."],
};

/** Renames Look back on a campaign's first session; other sessions are unchanged. */
export function firstSessionPrep(prep: Prep, isFirst: boolean): Prep {
  if (!isFirst) return prep;
  return { ...prep, sections: prep.sections.map((s) => (s.key === "look_back" ? { ...s, title: FIRST_LOOK.title, hint: FIRST_LOOK.hint } : s)) };
}

/** The how-to box for a step, with session 1's own text for Where things stand. */
export function stepGuide(sec: { key: string; title: string }): StepGuide | undefined {
  return sec.key === "look_back" && sec.title === FIRST_LOOK.title ? FIRST_LOOK_GUIDE : STEP_GUIDE[sec.key];
}

export function seedPrepFromStory(prep: Prep, story: StoryRow[]): Prep {
  const pcs = story.filter((r) => r.type === "pc" && r.status !== "retired" && r.status !== "dead");
  return seedPrep(prep, carryForwardSecrets(story), pcs);
}

/** "Prep score" (T-04.03.04): share of visible items marked ready. */
export function prepScore(prep: Prep) {
  const items = shownSections(prep.sections).filter((s) => !s.hidden).flatMap((s) => s.items);
  const done = items.filter((i) => i.done).length;
  return { done, total: items.length };
}

/** Steps ready, out of the visible steps (empty legacy steps don't count). */
export function stepScore(prep: Prep, fields?: BlockFieldMap) {
  const steps = shownSections(prep.sections).filter((s) => !s.hidden);
  return { done: steps.filter((s) => sectionReady(s, prep, fields)).length, total: steps.length };
}

/** Values saved beside the checklist by their own writer, so checklist saves can't roll them back. */
/** plannedEnd and pausedAt: null clears them. */
export type PrepMeta = { clock?: number; prepSeconds?: number; plannedEnd?: number | null; breakEvery?: number; pausedAt?: number | null; pausedMinutes?: number };

/**
 * Per-PC prep notes (T-04.02.06): who missed or came late last time, and who needs a
 * spotlight moment. Falls back to the PC's own "absent" status when last session has no attendance.
 */
export function partyNotes(
  pcs: { id: string; status: string }[],
  opts: { lastAttendance?: Attendance; needsMoment?: Set<string> },
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const p of pcs) {
    const mark = opts.lastAttendance?.[p.id];
    const notes: string[] = [];
    if (mark === "absent" || (!opts.lastAttendance && p.status === "absent")) notes.push("absent last time");
    else if (mark === "late") notes.push("late last time");
    if (opts.needsMoment?.has(p.id)) notes.push("needs a spotlight moment");
    out[p.id] = notes;
  }
  return out;
}

// Prep logic (F-04.02, F-04.03, F-03.03, F-03.04). Pure, so it is unit-tested.

export type PrepItem = { id: string; text: string; done: boolean };
export type PrepSection = { key: string; title: string; hint: string; hidden?: boolean; items: PrepItem[] };
export type Prep = {
  sections: PrepSection[];
  /** In-world clock, minutes since day 1 at 00:00 (T-05.01.05). */
  clock?: number;
  /** Time spent prepping this session, in seconds (T-04.03.04). */
  prepSeconds?: number;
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
 * Prep in three passes (flows workshop, Carter Dec 6): Ready to play in about 20 minutes, Deepen
 * when time allows, Lock in. Tonight is built from blocks (features/blocks). Keys from the older
 * 12-step sheet stay readable as LEGACY_SECTIONS, shown only when they still hold items.
 */
export const DEFAULT_SECTIONS: Omit<PrepSection, "items">[] = [
  { key: "look_back", title: "Look back", hint: "What happened last time, what the PCs changed, which threads are still open" },
  { key: "characters", title: "The PCs: goals and spotlight", hint: "Whose goal moves this week? Spotlight 1 or 2 PCs" },
  { key: "world_turn", title: "World turn", hint: "Each active faction moves one goal forward" },
  { key: "blocks", title: "Pick tonight's blocks", hint: "3 to 5 blocks in play order. The first one is your strong start" },
  { key: "deepen", title: "Deepen each block", hint: "Read-aloud, secret, tension, NPC lines, handout, reward. Stop whenever you're out of time" },
  { key: "secrets", title: "Secrets and clues", hint: "6 to 10 one-line secrets, not tied to a place" },
  { key: "npcs", title: "NPC cards", hint: "What each NPC wants, how they sound, and their first line" },
  { key: "freeze_kit", title: "Spare blocks and freeze kit", hint: "1 or 2 spare blocks and a few names, for when the players go somewhere you didn't plan" },
  { key: "review", title: "Rehearse aloud", hint: "Say the strong start and the big lines out loud once" },
];

/** Sections from the 12-step sheet: still filled by Add and intake, shown under "Other notes" when they have items. */
export const LEGACY_SECTIONS: Omit<PrepSection, "items">[] = [
  { key: "idea_shelf", title: "From the idea shelf", hint: "Parked ideas and player requests" },
  { key: "strong_start", title: "Strong start", hint: "Open on action, a choice or a mystery" },
  { key: "scenes", title: "Situations", hint: "Each written as a yes or no question" },
  { key: "locations", title: "Key locations and read-aloud", hint: "Three senses and a short read-aloud box" },
  { key: "monsters", title: "Encounters and rewards", hint: "Monsters for likely fights and rewards" },
];
const LEGACY_KEYS = new Set(LEGACY_SECTIONS.map((s) => s.key));
export const isLegacy = (key: string) => LEGACY_KEYS.has(key);

export type Pass = { key: string; title: string; blurb: string; steps: string[] };

/** The three passes, in order. Steps not listed (session zero, seeds, legacy) sit outside them. */
export const PASSES: Pass[] = [
  { key: "play", title: "Ready to play", blurb: "About 20 minutes. Do this first and you can run the session.", steps: ["look_back", "characters", "world_turn", "blocks"] },
  { key: "deepen", title: "Deepen", blurb: "When time allows. Each block gets richer.", steps: ["deepen", "secrets", "npcs"] },
  { key: "lock", title: "Lock in", blurb: "About 10 minutes, the day of the game.", steps: ["freeze_kit", "review"] },
];
export const passOf = (key: string) => PASSES.find((p) => p.steps.includes(key));
export const passMinutes = (pass: Pass) => pass.steps.reduce((n, k) => n + stepMinutes(k), 0);

/** The block fields Deepen walks through, in order (all on the block's template). */
export const DEEPEN_FIELDS: { key: string; label: string; hint: string }[] = [
  { key: "read_aloud", label: "Read aloud", hint: "Up to 4 sentences. End where the players react; never say what they feel or do." },
  { key: "secret", label: "Secret or lore tie", hint: "What this block can reveal, and how it ties to your world" },
  { key: "tension", label: "Tension", hint: "A clock, a rival or a cost that makes it urgent" },
  { key: "npc_lines", label: "NPC lines", hint: "One per line. @[NPC]: line" },
  { key: "handout", label: "Handout or puzzle", hint: "A note, map, riddle or prop to hand the players" },
  { key: "reward", label: "Reward", hint: "Treasure, a clue, an ally, a favor" },
];

/** Tonight's blocks: entity ids in play order, spares for the freeze kit, and Deepen items marked done without text. */
export type PrepBlocks = { order: string[]; spares: string[]; deepen?: Record<string, string[]> };

const ID = /^[0-9a-f-]{36}$/;
/** Keep only well-formed block lists: uuid ids, at most 12 tonight and 4 spares, no repeats. */
export function readPrepBlocks(raw: unknown): PrepBlocks | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const ids = (v: unknown, max: number) => [...new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && ID.test(x)) : [])].slice(0, max);
  const order = ids(r.order, 12);
  const spares = ids(r.spares, 4).filter((x) => !order.includes(x));
  const keys = new Set(DEEPEN_FIELDS.map((f) => f.key));
  const deepen: Record<string, string[]> = {};
  if (r.deepen && typeof r.deepen === "object" && !Array.isArray(r.deepen))
    for (const [k, v] of Object.entries(r.deepen).slice(0, 20))
      if (ID.test(k) && Array.isArray(v)) {
        const done = [...new Set(v.filter((x): x is string => typeof x === "string" && keys.has(x)))];
        if (done.length) deepen[k] = done;
      }
  return { order, spares, ...(Object.keys(deepen).length ? { deepen } : {}) };
}

/** Block fields by block id, open and DM-only together, so Deepen can tell what's written. */
export type BlockFieldMap = Record<string, Record<string, string>>;

/** Deepen items done for one block: written, or marked done without writing. */
export function deepenDone(prep: Pick<Prep, "blocks">, id: string, fields?: BlockFieldMap) {
  const marked = new Set(prep.blocks?.deepen?.[id] ?? []);
  const f = fields?.[id] ?? {};
  const done = DEEPEN_FIELDS.filter((d) => marked.has(d.key) || !!f[d.key]?.trim()).map((d) => d.key);
  return { done, total: DEEPEN_FIELDS.length };
}

/** Least blocks for "Pick tonight's blocks" to count as ready (the flow asks for 3 to 5). */
export const MIN_BLOCKS = 3;

/** Whether a step is ready. Blocks, Deepen and the spares count their own way; others need every item ticked. */
export function sectionReady(s: PrepSection, prep: Pick<Prep, "blocks">, fields?: BlockFieldMap) {
  if (s.hidden) return false;
  const order = prep.blocks?.order ?? [];
  if (s.key === "blocks") return order.length >= MIN_BLOCKS;
  if (s.key === "deepen") return order.length > 0 && order.every((id) => { const d = deepenDone(prep, id, fields); return d.done.length === d.total; });
  const ticked = s.items.length > 0 && s.items.every((i) => i.done);
  if (s.key === "freeze_kit") return (prep.blocks?.spares.length ?? 0) > 0 && (s.items.length === 0 || ticked);
  return ticked;
}

/** Steps the prep page lists: everything but empty legacy sections. */
export const shownSections = (sections: PrepSection[]) => sections.filter((s) => !isLegacy(s.key) || s.items.length > 0);

/** Total prep time the three passes add up to. */
export const PREP_GOAL_MINUTES = 70;

export type StepGuide = { minutes: number; how: string[]; template?: string };

/** Time budget, how-to and an optional fill-in template for each step. Legacy steps budget 0 minutes. */
export const STEP_GUIDE: Record<string, StepGuide> = {
  look_back: {
    minutes: 4,
    how: ["Read last session's notes (filled in below when there are any).", "Note what the PCs changed in the world.", "List the threads still open."],
  },
  characters: {
    minutes: 5,
    how: [
      "Read each PC's arc below: the obstacle in the world and the struggle inside them.",
      "Pick 1 or 2 PCs to spotlight this week. Put their obstacle in one of tonight's blocks.",
      "Mark who is away in Attendance.",
    ],
    template: "PC: … · Obstacle in play: … · Which block: …",
  },
  world_turn: {
    minutes: 5,
    how: [
      "Each active faction moves one short-term goal forward. Tick its clock.",
      "Pick one move that hits the PCs directly. It can become a block. The rest happen in the background.",
    ],
    template: "Faction: … · Goal it moves: … · Hits the PCs: yes / background",
  },
  blocks: {
    minutes: 6,
    how: [
      "Pick 3 to 5 blocks from your shelf and put them in play order.",
      "The first block is your strong start: open on action, a choice or a strange sight.",
      "Mix the jobs: a hook, an obstacle or two, a reveal, a showdown or a breather.",
    ],
  },
  deepen: {
    minutes: 25,
    how: [
      "Go block by block. Fill what helps you most at the table; skip what you don't need.",
      "Everything you write here saves to the block itself, so it's there in Run and next time you reuse it.",
    ],
  },
  secrets: {
    minutes: 5,
    how: ["One sentence each. They land wherever the players go.", "Unrevealed secrets carry forward from last time.", "Anything the players must learn gets three clues."],
  },
  npcs: {
    minutes: 10,
    how: [
      "For each NPC: what they want (in their own words), what makes them say yes or no, and how they sound.",
      "Write their opening line and replies for what the players are likely to do.",
      "For the one big moment, add 1 to 3 lines you must say.",
    ],
    template: "**NPC:** … · Wants: \"…\" · Yes if: … · No if: … · Voice: … · Opening line: \"…\" · If they …: …",
  },
  freeze_kit: {
    minutes: 5,
    how: [
      "Pick 1 or 2 spare blocks you could drop in anywhere. Run can reskin them on the spot.",
      "Add 5 names ready to use and a complication or two.",
    ],
    template: "Names: … · Complications: … · If stuck: …",
  },
  review: {
    minutes: 5,
    how: ["Say the strong start's read-aloud out loud once.", "Say each big NPC line out loud. Change any line that sounds stiff."],
  },
  idea_shelf: { minutes: 0, how: ["Ideas pulled from your Inbox. Turn one into a block, or leave it here."] },
  strong_start: { minutes: 0, how: ["The first block you pick is now your strong start. Move this into a block when you can."] },
  scenes: { minutes: 0, how: ["Situations from the old checklist. Each one can become a block."] },
  locations: { minutes: 0, how: ["Places and read-aloud from the old checklist. A block's Where and Read aloud hold these now."] },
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
  const sections: PrepSection[] = [...DEFAULT_SECTIONS, ...LEGACY_SECTIONS].map((d) => {
    const s = byKey.get(d.key);
    return { ...d, hidden: s?.hidden, items: cleanItems(s?.items) };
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
    ...(isCount(meta.clock) ? { clock: Math.floor(meta.clock) } : {}),
    ...(isCount(meta.prepSeconds) ? { prepSeconds: Math.floor(meta.prepSeconds) } : {}),
    ...(Object.keys(readAttendance(meta.attendance)).length ? { attendance: readAttendance(meta.attendance) } : {}),
    ...(isCount(meta.plannedEnd) && meta.plannedEnd < 1440 ? { plannedEnd: Math.floor(meta.plannedEnd) } : {}),
    ...(isCount(meta.breakEvery) ? { breakEvery: Math.floor(meta.breakEvery) } : {}),
    ...(isCount(meta.pausedAt) ? { pausedAt: Math.floor(meta.pausedAt) } : {}),
    ...(isCount(meta.pausedMinutes) ? { pausedMinutes: Math.floor(meta.pausedMinutes) } : {}),
  };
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
  const chars = has("characters");
  if (chars.items.length === 0) chars.items = pcs.map((p) => ({ id: `pc-${p.id}`, text: `@[${p.name}](${p.id})`, done: false }));
  return next;
}

/** A session's prep as its prep page shows it: secrets carried forward, active PCs listed. */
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

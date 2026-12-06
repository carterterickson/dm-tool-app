// Prep logic (F-04.02, F-04.03, F-03.03, F-03.04). Pure, so it is unit-tested.

export type PrepItem = { id: string; text: string; done: boolean };
export type PrepSection = { key: string; title: string; hint: string; hidden?: boolean; items: PrepItem[] };
export type Prep = {
  sections: PrepSection[];
  /** In-world clock, minutes since day 1 at 00:00 (T-05.01.05). */
  clock?: number;
  /** Time spent prepping this session, in seconds (T-04.03.04). */
  prepSeconds?: number;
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
 * The 12 prep steps, 75 minutes in all (Carter approved Dec 4; research report "How DMs prepare
 * sessions"). Keys from the older 8-step sheet stay, so saved prep keeps its items:
 * scenes became situations, monsters took in rewards ("Encounters and rewards").
 */
export const DEFAULT_SECTIONS: Omit<PrepSection, "items">[] = [
  { key: "look_back", title: "Look back", hint: "What happened last time, what the PCs changed, which threads are still open" },
  { key: "characters", title: "The PCs: goals and spotlight", hint: "Whose arc moves this week? Spotlight 1 or 2 PCs" },
  { key: "world_turn", title: "World turn: factions act", hint: "Each active faction moves one short-term goal forward" },
  { key: "idea_shelf", title: "Pull from the idea shelf", hint: "Pull in at most one or two parked ideas or player requests" },
  { key: "strong_start", title: "Strong start", hint: "Open on action, a choice or a mystery" },
  { key: "scenes", title: "Situations", hint: "4 to 6, each written as a yes or no question" },
  { key: "secrets", title: "Secrets and clues", hint: "6 to 10 one-line secrets, not tied to a place" },
  { key: "locations", title: "Key locations and read-aloud", hint: "Three senses and a short read-aloud box for each key place" },
  { key: "npcs", title: "NPC cards and the big moment", hint: "What each NPC wants, how they sound, and their first line" },
  { key: "monsters", title: "Encounters and rewards", hint: "Monsters for likely fights, one spare stat block, rewards tied to the PCs" },
  { key: "freeze_kit", title: "Freeze kit", hint: "For when the players go somewhere you didn't plan" },
  { key: "review", title: "Review and rehearse aloud", hint: "Check what's missing, then say the key lines out loud once" },
];

/** Total prep time the steps add up to. */
export const PREP_GOAL_MINUTES = 75;

export type StepGuide = { minutes: number; how: string[]; template?: string };

/** Time budget, how-to and an optional fill-in template for each step. */
export const STEP_GUIDE: Record<string, StepGuide> = {
  look_back: {
    minutes: 5,
    how: ["Read last session's notes (filled in below when there are any).", "Note what the PCs changed in the world.", "List the threads still open."],
  },
  characters: {
    minutes: 7,
    how: [
      "Read each PC's arc below: the obstacle in the world and the struggle inside them. Players shape the struggle; you build the obstacle.",
      "Pick 1 or 2 PCs to spotlight this week. Put their obstacle in the way, so their struggle shows.",
      "Give every other PC one hook that touches their arc. Mark who is away in Attendance.",
    ],
    template: "PC: … · Obstacle in play: … · How it pushes on their struggle: …",
  },
  world_turn: {
    minutes: 8,
    how: [
      "Each active faction moves one short-term goal forward. A finished short goal moves its mid-term goal. Tick its clock.",
      "Start with the strongest factions (the list below is sorted by Power). Favor moves that cross a PC's obstacle; that is where conflict comes from.",
      "Pick one move that hits the PCs directly. The rest happen in the background, so you can mention them if asked.",
    ],
    template: "Faction: … · Short-term goal it moves: … · Hits the PCs: yes / background",
  },
  idea_shelf: {
    minutes: 4,
    how: ["Look at parked ideas and player requests in your Inbox.", "Pull in at most one or two that fit this session. Leave the rest parked."],
  },
  strong_start: {
    minutes: 5,
    how: ["Start in the middle of something: a fight, a choice or a strange sight.", "Write the first line you'll say."],
  },
  scenes: {
    minutes: 10,
    how: [
      "Start where a PC goal collides with a faction or NPC goal. Write it as a yes or no question, like \"Will they get the ledger before the Guild does?\"",
      "Tag each likely, possible or unlikely, so you know what to skip when time runs short.",
      "Plan about 3 per hour of play.",
    ],
    template: "Will …? (likely)",
  },
  secrets: {
    minutes: 6,
    how: ["One sentence each. They land wherever the players go.", "Unrevealed secrets carry forward from last time.", "Anything the players must learn gets three clues."],
  },
  locations: {
    minutes: 10,
    how: [
      "Note three senses for each key place (smell, sound, touch work well).",
      "Write a read-aloud box of up to 4 sentences. End where the players react. Never say what they feel or do.",
      "Add what they find if they look closer.",
    ],
    template: "**Place:** … · Senses: …, …, … · Read aloud: … · If they look closer: …",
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
  monsters: {
    minutes: 5,
    how: [
      "Use compendium names so stat blocks open in the cockpit. Keep one spare stat block for a fight you didn't plan.",
      "Tie rewards to PC goals, then add a +1: a lead on another goal, a new contact, or a complication.",
    ],
  },
  freeze_kit: {
    minutes: 2,
    how: ["5 names ready to use.", "3 complications you can drop in anywhere.", "When stuck: have an NPC want something now, or ask the players what their characters do next."],
    template: "Names: … · Complications: … · If stuck: …",
  },
  review: {
    minutes: 3,
    how: ["Check each step has what you need.", "Read the strong start and the big-moment lines out loud once."],
  },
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
  const sections: PrepSection[] = DEFAULT_SECTIONS.map((d) => {
    const s = byKey.get(d.key);
    return { ...d, hidden: s?.hidden, items: cleanItems(s?.items) };
  });
  // The old 8-step sheet had Rewards on its own; it now lives in "Encounters and rewards".
  const rewards = byKey.get("rewards");
  if (rewards) sections.find((s) => s.key === "monsters")!.items.push(...cleanItems(rewards.items));
  for (const s of stored) if (s.key !== "rewards" && !DEFAULT_SECTIONS.some((d) => d.key === s.key)) sections.push({ ...s, items: cleanItems(s.items) });
  // Debrief "next time" seeds (M2) sit on top, where Carter starts reading.
  const seeds = sections.findIndex((s) => s.key === "seeds");
  if (seeds > 0) sections.unshift(...sections.splice(seeds, 1));
  const meta = (raw && typeof raw === "object" ? raw : {}) as Partial<Prep>;
  return {
    sections,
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
  const items = prep.sections.filter((s) => !s.hidden).flatMap((s) => s.items);
  const done = items.filter((i) => i.done).length;
  return { done, total: items.length };
}

/** Steps ready: a visible step counts once it has items and all are ticked. */
export function stepScore(prep: Prep) {
  const steps = prep.sections.filter((s) => !s.hidden);
  return { done: steps.filter((s) => s.items.length > 0 && s.items.every((i) => i.done)).length, total: steps.length };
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

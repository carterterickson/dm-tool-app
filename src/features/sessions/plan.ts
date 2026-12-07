import { blockJob, type PrepBlock } from "@/features/blocks/catalog";
import { clockView, factionGoalClock, frontView } from "@/features/story/living";
import type { StoryRow } from "./prep";

/**
 * Prep rework part 2 (Carter, Dec 7 picks): plan tonight from the session's length (shape first),
 * spotlight who's waited longest, and move what the world tracks. Pure helpers, tested in prep.test.
 */

/** Lengths the "We play" picker offers, in hours. */
export const PLAY_LENGTHS = [2, 2.5, 3, 3.5, 4, 5, 6];
export const DEFAULT_HOURS = 3;

/** Rough table minutes per block type (fights and heists run long, story moments short). */
export const BLOCK_MINUTES: Record<string, number> = {
  fight: 40,
  chase: 20,
  "heist or sneak": 40,
  talk: 25,
  investigate: 30,
  explore: 30,
  travel: 20,
  puzzle: 25,
  "trap or hazard": 15,
  downtime: 20,
  "story moment": 10,
};
export const minutesFor = (type: string | undefined) => BLOCK_MINUTES[type ?? ""] ?? 25;

const MIDDLE = ["obstacle", "reveal", "obstacle", "breather", "reveal"];

/**
 * The night's shape: recap and a break come off the top, about 40 minutes a block, then one slot
 * per block by job. The first is the hook (strong start), the last the showdown.
 */
export function sessionShape(hours: number) {
  const recap = 10;
  const pause = hours >= 3 ? 15 : 0;
  const play = Math.round(hours * 60) - recap - pause;
  const n = Math.max(2, Math.min(7, Math.round(play / 40)));
  return { play, recap, pause, jobs: ["hook", ...MIDDLE.slice(0, n - 2), "showdown"] };
}

/** "2 h 35 m" / "45 m". */
export function hm(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${h} h${m ? ` ${m} m` : ""}` : `${m} m`;
}

export type PlanContext = {
  /** Open thread names, hot ones first. */
  threads: string[];
  pcs: { id: string; name: string }[];
  /** Situation names (from the world and the old Situations notes). */
  situations: string[];
  /** PCs picked for the spotlight tonight. */
  spotlight?: string[];
};

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z][a-z']{3,}/g) ?? []);
const STOP = new Set(["with", "from", "that", "this", "they", "their", "what", "when", "where", "into", "over", "have", "will", "about"]);
/** Same name, or two longer words in common. */
function touches(text: string, name: string) {
  const t = text.toLowerCase();
  if (name.trim().length > 3 && t.includes(name.toLowerCase())) return true;
  const mine = words(text);
  return [...words(name)].filter((w) => !STOP.has(w) && mine.has(w)).length >= 2;
}

export type BlockIdea = { block: PrepBlock; why: string[] };

/**
 * Three blocks for one slot, each with why it's there: the slot's job, a spotlight PC or any PC it
 * mentions, an open thread or a situation it touches. Blocks already tonight are left out.
 */
export function recommendBlocks(blocks: PrepBlock[], taken: Set<string>, job: string, ctx: PlanContext, n = 3): BlockIdea[] {
  const spot = new Set(ctx.spotlight ?? []);
  return blocks
    .filter((b) => !taken.has(b.id))
    .map((b) => {
      const text = [b.name, b.summary, ...Object.values(b.fields)].join(" ");
      const why: string[] = [];
      let score = 0;
      if (b.job === job) {
        score += 3;
        why.push(`Fits the ${blockJob(job)?.label ?? job} slot`);
      }
      for (const pc of ctx.pcs)
        if (text.includes(pc.id) || touches(text, pc.name)) {
          score += spot.has(pc.id) ? 3 : 1;
          why.push(spot.has(pc.id) ? `Spotlight: ${pc.name}` : `Ties to ${pc.name}`);
        }
      const thread = ctx.threads.find((t) => touches(text, t));
      if (thread) {
        score += 2;
        why.push(`Thread: ${thread}`);
      }
      const sit = ctx.situations.find((s) => touches(text, s));
      if (sit) {
        score += 1;
        why.push(`Situation: ${sit}`);
      }
      return { block: b, why: why.length ? why : ["On your shelf"], score };
    })
    .sort((a, b) => b.score - a.score || a.block.name.localeCompare(b.block.name))
    .slice(0, n)
    .map(({ block, why }) => ({ block, why }));
}

/** Kinds of spotlight moment (Carter, Dec 7: not only "what gets in their way"). */
export const SPOTLIGHT_KINDS: { key: string; label: string; ask: string }[] = [
  { key: "obstacle", label: "Something gets in their way", ask: "What stands between them and their goal tonight?" },
  { key: "lore", label: "A lore reveal about them", ask: "What do they learn about their past, people or power?" },
  { key: "battle", label: "An epic battle moment", ask: "What fight lets them shine, and what's at stake for them?" },
  { key: "discovery", label: "Self-discovery", ask: "What do they find out about who they are?" },
  { key: "choice", label: "A hard choice", ask: "What two things they care about pull against each other?" },
  { key: "past", label: "Someone from their past", ask: "Who shows up, and what do they want from them?" },
  { key: "temptation", label: "A temptation", ask: "What's offered, and what would it cost?" },
  { key: "win", label: "A win they earned", ask: "What step toward their goal do they get to take?" },
  { key: "loss", label: "A loss or setback", ask: "What do they lose, and what does it push them to do?" },
  { key: "skill", label: "A chance to show what they do best", ask: "Where does their special skill matter most?" },
];

export type SpotPick = { pc: string; kind: string; text: string; block?: string };

export type SpotlightPc = {
  id: string;
  name: string;
  player?: string;
  goals: { short?: string; mid?: string; long?: string };
  /** Played sessions since their last spotlight moment; null = none on record. */
  waited: number | null;
  needsMoment: boolean;
};

/** "last session", "3 sessions ago", "not yet". */
export function waitedText(w: number | null) {
  if (w === null) return "no spotlight yet";
  if (w === 0) return "last session";
  return `${w + 1} sessions ago`;
}

/** Sessions since each PC's last spotlight moment, from per-session counts oldest first. */
export function sessionsWaited(perSession: number[]): number | null {
  for (let i = perSession.length - 1; i >= 0; i--) if (perSession[i] > 0) return perSession.length - 1 - i;
  return null;
}

/** Who's waited longest: no moment on record first, then most sessions; at most `n`. */
export function suggestSpotlight(pcs: SpotlightPc[], n = 2): string[] {
  const rank = (p: SpotlightPc) => (p.waited === null ? 1000 : p.waited) + (p.needsMoment ? 0.5 : 0);
  return [...pcs].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name)).slice(0, n).map((p) => p.id);
}

const ID = /^[0-9a-f-]{36}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export function readSpotlight(raw: unknown): SpotPick[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set(SPOTLIGHT_KINDS.map((k) => k.key));
  const seen = new Set<string>();
  const out: SpotPick[] = [];
  for (const r of raw.slice(0, 12)) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    if (typeof x.pc !== "string" || !ID.test(x.pc) || seen.has(x.pc)) continue;
    seen.add(x.pc);
    const kind = kinds.has(x.kind as string) ? (x.kind as string) : "obstacle";
    out.push({ pc: x.pc, kind, text: str(x.text, 2000), ...(typeof x.block === "string" && ID.test(x.block) ? { block: x.block } : {}) });
  }
  return out;
}

// World turn (pick A, "Advance list") ------------------------------------------------------

/** One thing the world tracks, as the World turn step lists it. */
export type Tracked = {
  /** The clock, front or NPC to move. */
  id: string;
  kind: "clock" | "front" | "npc";
  /** Who it belongs to: "House Fenmoor", "The Wreckers (front)". */
  name: string;
  /** What moves: "The next wreck", "Portent: the bells ring", "Agenda: search the chapel". */
  label: string;
  filled: number;
  segments: number;
  /** Owner id (faction for a clock), for attaching news. */
  owner?: string;
};

/** Steps each kind can take: clocks +1/+2, a front its next portent, an NPC its next move. */
export const stepsFor = (t: Tracked) => (t.kind === "clock" ? [0, 1, 2] : [0, 1]).filter((n) => n === 0 || t.kind !== "clock" || t.filled + n <= t.segments);

export type TurnPlan = {
  /** Tracked id → steps (0 = stays). */
  moves: Record<string, number>;
  /** "Something new happened", attached to a faction, NPC, PC, place or block. */
  news: { text: string; source?: string }[];
  /** World turn number once applied; the list locks. */
  applied?: number;
};

export function readTurn(raw: unknown): TurnPlan | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const moves: Record<string, number> = {};
  if (r.moves && typeof r.moves === "object" && !Array.isArray(r.moves))
    for (const [k, v] of Object.entries(r.moves).slice(0, 60)) if (ID.test(k) && typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 2) moves[k] = v;
  const news = (Array.isArray(r.news) ? r.news : [])
    .slice(0, 20)
    .map((n) => (n && typeof n === "object" ? (n as Record<string, unknown>) : {}))
    .map((n) => ({ text: str(n.text, 200).trim(), ...(typeof n.source === "string" && ID.test(n.source) ? { source: n.source } : {}) }))
    .filter((n) => n.text);
  const applied = typeof r.applied === "number" && Number.isInteger(r.applied) && r.applied > 0 ? r.applied : undefined;
  return { moves, news, ...(applied ? { applied } : {}) };
}

/** The events applyWorldTurn saves for a plan: one per move, one per bit of news. */
export function turnEvents(tracked: Tracked[], plan: TurnPlan, portentText: (t: Tracked) => string = (t) => t.label) {
  const out: { text: string; source: string | null; effects: ({ kind: "tick"; clock: string; by: number } | { kind: "portent"; front: string })[]; rumor: boolean }[] = [];
  for (const t of tracked) {
    const by = plan.moves[t.id] ?? 0;
    if (!by) continue;
    if (t.kind === "clock") out.push({ text: `${t.name}: ${t.label} moves to ${Math.min(t.segments, t.filled + by)}/${t.segments}`.slice(0, 200), source: t.owner ?? t.id, effects: [{ kind: "tick", clock: t.id, by }], rumor: false });
    else if (t.kind === "front") out.push({ text: portentText(t).slice(0, 200), source: t.id, effects: [{ kind: "portent", front: t.id }], rumor: true });
    else out.push({ text: `${t.name} acts: ${t.label.replace(/^Agenda: /, "")}`.slice(0, 200), source: t.id, effects: [], rumor: false });
  }
  for (const n of plan.news) out.push({ text: n.text, source: n.source ?? null, effects: [], rumor: false });
  return out;
}

// Builders the prep page runs on the server -------------------------------------------------

const plainName = (s: string) => s.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1");

/**
 * What the World turn step lists, from the living-world rows: each faction's goal clock, other
 * running clocks, fronts with a portent left, and NPCs set to act in world turns.
 */
export function trackedFrom(rows: StoryRow[]): Tracked[] {
  const of = (t: string) => rows.filter((r) => r.type === t);
  const clocks = of("clock");
  const running = (c: StoryRow) => !["paused", "done", "stopped"].includes(c.status) && !clockView(c).full;
  const out: Tracked[] = [];
  const used = new Set<string>();
  for (const f of of("faction").filter((f) => f.status !== "destroyed")) {
    const c = factionGoalClock(f, clocks);
    if (!c || !running(c)) continue;
    const v = clockView(c);
    used.add(c.id);
    out.push({ id: c.id, kind: "clock", name: f.name, label: c.name, filled: v.filled, segments: v.segments, owner: f.id });
  }
  for (const c of clocks.filter((c) => !used.has(c.id) && running(c))) {
    const v = clockView(c);
    out.push({ id: c.id, kind: "clock", name: c.name, label: "Clock", filled: v.filled, segments: v.segments });
  }
  for (const fr of of("front").map(frontView).filter((f) => f.next && f.status !== "resolved")) {
    out.push({ id: fr.id, kind: "front", name: `${fr.name} (front)`, label: `Portent: ${plainName(fr.next!)}`, filled: fr.done, segments: fr.portents.length });
  }
  for (const n of of("npc").filter((n) => n.fields.agenda === "yes")) {
    const next = (n.fields.next_moves ?? "").split("\n").map((x) => x.trim()).find(Boolean);
    out.push({ id: n.id, kind: "npc", name: n.name, label: `Agenda: ${next ? plainName(next) : "acts on what they want"}`, filled: 0, segments: 1 });
  }
  return out;
}

/** PCs for the spotlight picker, with how long each has waited. */
export function spotlightPcs(rows: { pc: StoryRow; perSession: number[]; needsMoment: boolean }[]): SpotlightPc[] {
  return rows.map(({ pc, perSession, needsMoment }) => ({
    id: pc.id,
    name: pc.name,
    ...(pc.fields.player ? { player: pc.fields.player } : {}),
    goals: { short: pc.fields.goal_short, mid: pc.fields.goal_mid, long: pc.fields.goals },
    waited: sessionsWaited(perSession),
    needsMoment,
  }));
}

/* ── Strong start (Carter's pick B: 3 openings from the campaign, each with A's five answers) ── */

/** The strong start's five answers (pick A's info, kept on every pitch). */
export type StartPlan = { title: string; where: string; happening: string; tie: string; choice: string; senses: string };

export const START_QUESTIONS: { key: keyof Omit<StartPlan, "title">; label: string; hint: string }[] = [
  { key: "where", label: "Where are they when it starts?", hint: "A place and a moment: the inn, mid-supper" },
  { key: "happening", label: "What's already happening?", hint: "Something in motion that needs them now" },
  { key: "tie", label: "Which thread or PC goal does it touch?", hint: "Last session's open thread, or a spotlight PC's goal" },
  { key: "choice", label: "What choice do they face in the first 2 minutes?", hint: "Two or three real options: open it, chase them, or help" },
  { key: "senses", label: "What do they see, hear or smell?", hint: "One of each, concrete" },
];

/** Keep a saved strong start only if it is well formed. */
export function readStart(raw: unknown): StartPlan | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: StartPlan = { title: str(r.title, 120), where: str(r.where, 400), happening: str(r.happening, 600), tie: str(r.tie, 400), choice: str(r.choice, 400), senses: str(r.senses, 400) };
  return Object.values(out).some((v) => v.trim()) ? out : undefined;
}

export type StartTest = { key: "mid" | "last" | "spotlight" | "choice"; label: string; ok: boolean };

/**
 * The 4 tests every strong start should pass: starts mid-action, ties to last time, hooks a spotlight
 * PC (any PC when none is picked), and puts a choice in front of the players.
 */
export function startTests(s: Partial<StartPlan>, ctx: { spotlight: string[]; pcs: string[]; threads: string[] }): StartTest[] {
  const all = [s.where, s.happening, s.tie, s.choice].join(" ").toLowerCase();
  const names = (ctx.spotlight.length ? ctx.spotlight : ctx.pcs).flatMap((n) => [n, n.split(/\s+/)[0]]).filter((n) => n.length > 2);
  const mentions = (list: string[]) => list.some((n) => all.includes(n.toLowerCase()));
  return [
    { key: "mid", label: "Starts mid-action", ok: (s.happening ?? "").trim().length > 8 },
    { key: "last", label: "Ties to last time", ok: (s.tie ?? "").trim().length > 3 || mentions(ctx.threads) },
    { key: "spotlight", label: ctx.spotlight.length ? "Hooks a spotlight PC" : "Hooks a PC", ok: mentions(names) },
    { key: "choice", label: "A choice in 2 minutes", ok: (s.choice ?? "").trim().length > 3 },
  ];
}

/* ── Develop blocks: Look closer and Rewards (Carter's picks, Dec 7) ── */

/** Checks for Look closer, in the order DMs reach for them. */
export const CHECKS = ["Perception", "Investigation", "Insight", "Arcana", "History", "Nature", "Religion", "Survival", "Medicine", "Detect Magic"];

/** Reward slots (Carter's pick A): any number in each, as long as they fit the story. */
export const REWARD_SLOTS: { key: string; hint: string }[] = [
  { key: "On defeated foes", hint: "What they carried: coin, gear, a letter, a key" },
  { key: "Hidden", hint: "Found with a search. Give the DC: Investigation DC 15" },
  { key: "Puzzle or challenge solved", hint: "What solving it opens or earns" },
  { key: "Clever play", hint: "A favor, an ally, a shortcut, a goal step" },
];

/** Split a Rewards field into its slots; lines without a known slot go under "Other". */
export function rewardSlots(text: string | undefined) {
  const out: Record<string, string[]> = Object.fromEntries([...REWARD_SLOTS.map((s) => [s.key, [] as string[]]), ["Other", []]]);
  for (const l of (text ?? "").split("\n").map((x) => x.trim()).filter(Boolean)) {
    const slot = REWARD_SLOTS.find((s) => l.toLowerCase().startsWith(`${s.key.toLowerCase()}:`));
    if (slot) out[slot.key].push(l.slice(slot.key.length + 1).trim());
    else out.Other.push(l);
  }
  return out;
}
export const joinRewards = (slots: Record<string, string[]>) =>
  [...REWARD_SLOTS.flatMap((s) => (slots[s.key] ?? []).map((t) => `${s.key}: ${t}`)), ...(slots.Other ?? [])].join("\n");

/** "Perception DC 13: salt on the glass" → its parts; null when it doesn't follow the shape. */
export function readDetail(line: string) {
  const m = /^(.+?)\s+DC\s*(\d{1,2})\s*[:·-]\s*(.+)$/i.exec(line.trim());
  return m ? { check: m[1].trim(), dc: Number(m[2]), text: m[3].trim() } : null;
}


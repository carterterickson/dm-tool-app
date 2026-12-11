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
  /** An NPC's agenda fields after its move: the move used up, and where it went. */
  after?: { next_moves: string; whereabouts?: string };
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
  const out: { text: string; source: string | null; effects: ({ kind: "tick"; clock: string; by: number } | { kind: "portent"; front: string } | { kind: "field"; entity: string; values: Record<string, string> })[]; rumor: boolean }[] = [];
  for (const t of tracked) {
    const by = plan.moves[t.id] ?? 0;
    if (!by) continue;
    if (t.kind === "clock") out.push({ text: `${t.name}: ${t.label} moves to ${Math.min(t.segments, t.filled + by)}/${t.segments}`.slice(0, 200), source: t.owner ?? t.id, effects: [{ kind: "tick", clock: t.id, by }], rumor: false });
    else if (t.kind === "front") out.push({ text: portentText(t).slice(0, 200), source: t.id, effects: [{ kind: "portent", front: t.id }], rumor: true });
    // The move is used up (and the NPC goes where it took them), as the World page's own turn does.
    else out.push({ text: `${t.name} acts: ${t.label.replace(/^Agenda: /, "")}`.slice(0, 200), source: t.id, effects: t.after ? [{ kind: "field", entity: t.id, values: t.after }] : [], rumor: false });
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
  // Only active fronts advance, as in the World page's own world turn (proposeWorldTurn).
  for (const fr of of("front").map(frontView).filter((f) => f.next && f.status === "active")) {
    out.push({ id: fr.id, kind: "front", name: `${fr.name} (threat)`, label: `Warning sign: ${plainName(fr.next!)}`, filled: fr.done, segments: fr.portents.length });
  }
  const places = new Set(rows.filter((r) => ["location", "site", "room", "shop", "region"].includes(r.type)).map((r) => r.id));
  for (const n of of("npc").filter((n) => n.fields.agenda === "yes" && !["dead", "gone"].includes(n.status))) {
    const moves = (n.fields.next_moves ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
    const next = moves[0];
    const to = next ? [...next.matchAll(/@\[[^\]\n]{1,200}\]\(([0-9a-f-]{36})\)/g)].map((m) => m[1]).find((id) => places.has(id)) : undefined;
    out.push({
      id: n.id,
      kind: "npc",
      name: n.name,
      label: `Agenda: ${next ? plainName(next) : "acts on what they want"}`,
      filled: 0,
      segments: 1,
      ...(next ? { after: { next_moves: moves.slice(1).join("\n"), ...(to ? { whereabouts: to } : {}) } } : {}),
    });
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


/* ── Handouts and puzzles (Carter's pick B: a proven type, reskinned to the block) ── */

export type PuzzleType = { key: string; kind: "Puzzle" | "Handout"; label: string; blurb: string; minutes?: number; hints?: [string, string, string]; fail?: string; bypass?: string; voice?: string };

/** Types that work at the table, with the hint ladder, cost and bypass pre-filled for a puzzle. */
export const PUZZLE_TYPES: PuzzleType[] = [
  { key: "riddle", kind: "Puzzle", label: "Riddle", blurb: "A question with one clever answer. 5-10 min. Best when the answer is something in the room.", minutes: 10, hints: ["Point at the object the answer names.", "Give the first letter, or a rhyme for the answer.", "An NPC or a carving all but says it."], fail: "A wrong answer costs something small: a jolt of damage, a door that seals for a minute.", bypass: "Force it: Strength DC 18, loud, and it breaks what's behind it." },
  { key: "mechanism", kind: "Puzzle", label: "Mechanism", blurb: "Levers, dials or gears that must be set right. 10-15 min. Best when the parts can be touched and tested.", minutes: 15, hints: ["Show what one part moves when touched.", "A worn groove or scratch marks the right setting.", "Someone who built or used it explains half of it."], fail: "A wrong setting triggers a trap or makes noise that draws guards.", bypass: "Thieves' tools DC 18, or break it with Strength DC 20: loud and slow." },
  { key: "sequence", kind: "Puzzle", label: "Sequence", blurb: "Do things in the right order. 10-20 min. Good when the order is written somewhere else in the world.", minutes: 20, hints: ["Remind them where they saw the order before.", "The first step glows, clicks or sounds right when done.", "A clue in the room spells out the order outright."], fail: "A wrong step resets it and costs a turn of noise or a small hazard.", bypass: "Skip it with a spell or a hard check (DC 18), at a cost: time, noise or a spent resource." },
  { key: "logic", kind: "Puzzle", label: "Logic", blurb: "Clues that rule things out: who lies, which door. 15-20 min. Best for players who like to reason aloud.", minutes: 20, hints: ["Restate the clues as a short list.", "Rule out one wrong answer for them.", "Let an Intelligence check (DC 13) give the key deduction."], fail: "Choosing wrong opens the wrong door: a fight, a trap or a lost clue.", bypass: "Ask the one NPC who knows, for a price." },
  { key: "cipher", kind: "Puzzle", label: "Cipher", blurb: "A coded message. 10-20 min. Best as a handout the players can hold and work on.", minutes: 20, hints: ["Point out a repeated symbol or word.", "Give the key to one letter or word.", "A found key or a scholar decodes half."], fail: "Time passes: the thing the message warns about happens first.", bypass: "Comprehend Languages, or a sage in town for coin and a day." },
  { key: "matching", kind: "Puzzle", label: "Matching", blurb: "Put things with their pairs: statues to names, keys to locks. 10 min. Easy to run, easy to reskin.", minutes: 10, hints: ["Show one correct pair.", "Group the items by a visible trait.", "An inscription names most of the pairs."], fail: "A wrong pair locks one choice for the rest of the scene.", bypass: "Try every combination: it works, but takes an hour of game time." },
  { key: "letter", kind: "Handout", label: "Letter", blurb: "A letter in a character's voice. Reveals a plan, a relationship or a secret. Found on a body, in a desk, handed over.", voice: "Who wrote it, to whom, and how they sound" },
  { key: "journal", kind: "Handout", label: "Journal page", blurb: "A torn page from someone's diary. Good for backstory, a warning, or how someone died.", voice: "Whose journal, and how they felt that day" },
  { key: "map", kind: "Handout", label: "Map", blurb: "A rough map with notes in the margin. Shows a route, a hidden room or where something was buried.", voice: "Who drew it, and what they marked" },
  { key: "notice", kind: "Handout", label: "Notice", blurb: "A posted notice: a law, a reward, an announcement. Shows what the town thinks is happening.", voice: "Who posted it, and what they want people to do" },
  { key: "wanted", kind: "Handout", label: "Wanted poster", blurb: "A face, a crime and a bounty. Hooks a fight, a chase or a moral choice.", voice: "Who is wanted, by whom, and the reward" },
];

export type HandoutPlan = { type: string; text: string; solution: string; hints: [string, string, string]; fail: string; bypass: string; time: string; from: string; reveal: string };
export const emptyHandout = (): HandoutPlan => ({ type: "", text: "", solution: "", hints: ["", "", ""], fail: "", bypass: "", time: "", from: "", reveal: "" });

const HANDOUT_LINES: [keyof HandoutPlan | "hint1" | "hint2" | "hint3", string][] = [
  ["from", "From"],
  ["reveal", "Revealed when"],
  ["solution", "Solution"],
  ["hint1", "Hint 1"],
  ["hint2", "Hint 2"],
  ["hint3", "Hint 3"],
  ["fail", "If they fail"],
  ["bypass", "Bypass"],
  ["time", "Time cap"],
];

/** Separates the player-facing text from the DM's labelled lines, so text like "From: Mira" stays text. */
const DM_LINES = "── For the DM ──";

/** The block's Handout field as text: "Puzzle · Sequence", the text, a divider, then labelled lines. */
export function writeHandout(h: HandoutPlan): string {
  const t = PUZZLE_TYPES.find((x) => x.key === h.type);
  const val = (k: (typeof HANDOUT_LINES)[number][0]) => (k === "hint1" ? h.hints[0] : k === "hint2" ? h.hints[1] : k === "hint3" ? h.hints[2] : (h[k] as string));
  const meta = HANDOUT_LINES.filter(([k]) => val(k).trim()).map(([k, l]) => `${l}: ${val(k).trim().replace(/\s*\n\s*/g, " ")}`);
  if (!t) return h.text.trim();
  return [`${t.kind} · ${t.label}`, h.text.trim(), DM_LINES, ...meta].filter(Boolean).join("\n");
}

/** Read the Handout field back. Text written before types keeps working: it all becomes the text. */
export function readHandout(raw: string | undefined): HandoutPlan {
  const h = emptyHandout();
  const rows = (raw ?? "").split("\n");
  const head = /^(Puzzle|Handout) · (.+)$/.exec(rows[0]?.trim() ?? "");
  const t = head && PUZZLE_TYPES.find((x) => x.kind === head[1] && x.label === head[2].trim());
  if (!t) return { ...h, text: (raw ?? "").trim() };
  h.type = t.key;
  // Only lines after the last divider are the DM's; everything above it is the handout text as typed.
  const cut = rows.map((r) => r.trim()).lastIndexOf(DM_LINES);
  const text = cut > 0 ? rows.slice(1, cut) : rows.slice(1);
  for (const r of cut > 0 ? rows.slice(cut + 1) : []) {
    const hit = HANDOUT_LINES.find(([, l]) => r.startsWith(`${l}: `));
    if (!hit) continue;
    const v = r.slice(hit[1].length + 2).trim();
    if (hit[0] === "hint1") h.hints[0] = v;
    else if (hit[0] === "hint2") h.hints[1] = v;
    else if (hit[0] === "hint3") h.hints[2] = v;
    else (h as Record<string, unknown>)[hit[0]] = v;
  }
  h.text = text.join("\n").trim();
  return h;
}

/** A fresh plan for a type, with the hint ladder, cost, bypass and time cap filled in. Every type starts empty (card #451). */
export function handoutFor(type: string): HandoutPlan {
  const t = PUZZLE_TYPES.find((x) => x.key === type);
  const h = { ...emptyHandout(), type };
  if (t?.kind === "Puzzle") return { ...h, hints: [...(t.hints ?? ["", "", ""])] as [string, string, string], fail: t.fail ?? "", bypass: t.bypass ?? "", time: `${t.minutes ?? 15} min` };
  return h;
}

/** True when a plan holds nothing the DM wrote (a type's own presets don't count). */
export function handoutBlank(h: HandoutPlan): boolean {
  return writeHandout(h) === writeHandout(handoutFor(h.type)) || !writeHandout(h).trim();
}

/** Between saved handouts in the block's Handout field. Run shows the field as text, so it reads as a divider. */
export const HANDOUT_SEP = "═══ Next handout ═══";

/** The block's saved handouts and puzzles (card #451: one block can hold several). */
export function readHandouts(raw: string | undefined): HandoutPlan[] {
  return (raw ?? "")
    .split(/\n?^[ \t]*═══ Next handout ═══[ \t]*$\n?/m)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(readHandout);
}

export function writeHandouts(list: HandoutPlan[]): string {
  return list.map(writeHandout).filter((x) => x.trim()).join(`\n${HANDOUT_SEP}\n`);
}

/** One line naming a saved handout: "Puzzle · Sequence: Nine bells hang…". */
export function handoutLabel(h: HandoutPlan): { kind: string; text: string } {
  const t = PUZZLE_TYPES.find((x) => x.key === h.type);
  const line = h.text.trim().split("\n")[0] ?? "";
  return { kind: t ? `${t.kind} · ${t.label}` : "Written by you", text: line.length > 90 ? `${line.slice(0, 88)}…` : line || "(no text yet)" };
}

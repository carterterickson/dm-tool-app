// Character Arcs sheet and Faction tracker, built on ideas from the GM's Handbooks of
// Proactive Roleplaying and Collaborative Campaign Design. Our own wording; pure, so unit-tested.
import type { StoryRow } from "@/features/sessions/prep";

/** The four words the books use, shown wherever arcs appear. */
export const GLOSSARY: { term: string; means: string }[] = [
  { term: "Conflict", means: "Friction between a character and some force, settled through action. It doesn't have to be a fight." },
  { term: "Obstacle", means: "An outside source of conflict that keeps the character from what they want. You build these." },
  { term: "Struggle", means: "An inside source of conflict, like a desire or compulsion, that the character is trying to resolve." },
  { term: "Flaw", means: "The most common struggle: a trait such as greed or pride that gets in the character's own way." },
];

export type ArcType = "destroying" | "seeking" | "controlling" | "connecting";

export const ARC_TYPES: Record<ArcType, { label: string; about: string; plays: string; struggles: string[] }> = {
  destroying: {
    label: "Destroying",
    about: "Something must be torn down, broken up or killed.",
    plays: "Lots of enemies, battles and raids on places or groups.",
    struggles: [
      "Guilt over harm they caused, or failed to stop",
      "Shame tied to the very thing they want to destroy",
      "Fear of what it could do to them",
      "Feeling powerless against something so big",
      "Dread that an old tragedy will happen to someone else",
    ],
  },
  seeking: {
    label: "Seeking",
    about: "They want to find a truth, a person or a place.",
    plays: "Travel, exploring, research and experiments.",
    struggles: [
      "Grief for something lost that might still be found",
      "Grief for something gone for good",
      "Doubting their own worth or wits after a failure",
      "A restless emptiness, even with every comfort",
      "No purpose that makes life feel worth it",
    ],
  },
  controlling: {
    label: "Controlling",
    about: "They want sway over a group, a place or an institution.",
    plays: "Politics, bargaining, social scenes and the odd knife in the dark.",
    struggles: [
      "Overconfidence in their own right to lead",
      "A wrong in the world they can't leave alone",
      "Watching something they care about be run badly",
      "Duty or expectations laid on them by family or society",
    ],
  },
  connecting: {
    label: "Connecting",
    about: "They want a bond with someone: friend, family, lover or partner.",
    plays: "Slow, patient scenes of getting to know another character.",
    struggles: [
      "Being turned away by someone who matters",
      "A broken bond with someone they still care about",
      "Loneliness, romantic or otherwise",
      "Believing they are unlovable or meant to be alone",
    ],
  },
};

export const ARC_STAGES = ["inciting incident", "rising action", "climax", "falling action", "done"] as const;

/** Older saves used setup / rising / crisis / payoff. */
export function arcStage(v: string | undefined): string {
  const old: Record<string, string> = { setup: "inciting incident", rising: "rising action", crisis: "climax", payoff: "falling action" };
  const s = (v ?? "").trim();
  return old[s] ?? s;
}

/** Leading questions, each aimed at the half of an arc the player hasn't settled yet. Our own list. */
export const LEADING_QUESTIONS: { q: string; finds: "obstacle" | "struggle" }[] = [
  { q: "Who would celebrate if your character failed?", finds: "obstacle" },
  { q: "What place does your character avoid, and what is waiting there?", finds: "obstacle" },
  { q: "Who has something that should be your character's?", finds: "obstacle" },
  { q: "What rule, law or custom keeps your character from what they want?", finds: "obstacle" },
  { q: "Which group would pay to see your character stopped?", finds: "obstacle" },
  { q: "What mystery from your character's past is still unsolved?", finds: "obstacle" },
  { q: "Who is your character's opposite, and how did you meet?", finds: "obstacle" },
  { q: "What is coming for your character's home if nobody acts?", finds: "obstacle" },
  { q: "Who or what took something from your character?", finds: "obstacle" },
  { q: "What door is locked to your character that is open to everyone else?", finds: "obstacle" },
  { q: "What does your character tell themselves to sleep at night?", finds: "struggle" },
  { q: "What would your character never admit to the party?", finds: "struggle" },
  { q: "When did your character last let someone down?", finds: "struggle" },
  { q: "What does your character want that they think they don't deserve?", finds: "struggle" },
  { q: "What habit does your character fall back on when things go wrong?", finds: "struggle" },
  { q: "Whose voice does your character hear when they doubt themselves?", finds: "struggle" },
  { q: "What would your character trade their best quality for?", finds: "struggle" },
  { q: "What does your character envy in another party member?", finds: "struggle" },
  { q: "What promise is your character afraid they can't keep?", finds: "struggle" },
  { q: "What moment does your character replay over and over?", finds: "struggle" },
];

export type ArcView = {
  pc: StoryRow;
  type: ArcType | null;
  obstacle: string;
  struggle: string;
  stage: string;
  /** The half to build next, or null when both are set. */
  missing: "obstacle" | "struggle" | "both" | null;
};

export function arcView(pc: StoryRow): ArcView {
  const t = pc.fields.arc_type as ArcType | undefined;
  const obstacle = (pc.fields.obstacle ?? "").trim();
  const struggle = (pc.fields.struggle ?? "").trim() || (pc.fields.fears ?? "").trim();
  const missing = !obstacle && !struggle ? "both" : !obstacle ? "obstacle" : !struggle ? "struggle" : null;
  return { pc, type: t && t in ARC_TYPES ? t : null, obstacle, struggle, stage: arcStage(pc.fields.arc_stage), missing };
}

/** One arc of a PC. A PC can have several (Carter, Dec 11); the first may live on the PC's own fields. */
export type PcArc = {
  id: string;
  /** The entity to edit: the PC itself for the arc kept on its fields. */
  editId: string;
  name: string;
  question: string;
  type: ArcType | null;
  stage: string;
  obstacle: string;
  struggle: string;
  hook: string;
  status: string;
  /** Kept on the PC's own fields (from before several arcs per PC). */
  onPc: boolean;
};

const hasOwnArc = (pc: StoryRow) => ["arc_question", "arc_type", "obstacle", "struggle", "arc_stage"].some((k) => (pc.fields[k] ?? "").trim());

/** Every arc of a PC: the one on the PC's fields (if any), then its PC arc entries in the order added. */
export function pcArcs(pc: StoryRow, rows: StoryRow[]): PcArc[] {
  const view = (r: StoryRow, onPc: boolean): PcArc => {
    const t = r.fields.arc_type as ArcType | undefined;
    return {
      id: r.id,
      editId: r.id,
      name: onPc ? pc.name : r.name,
      question: (r.fields.arc_question ?? "").trim(),
      type: t && t in ARC_TYPES ? t : null,
      stage: arcStage(r.fields.arc_stage),
      obstacle: (r.fields.obstacle ?? "").trim(),
      struggle: (r.fields.struggle ?? "").trim() || (onPc ? (pc.fields.fears ?? "").trim() : ""),
      hook: (r.fields.hook ?? "").trim(),
      status: onPc ? "active" : r.status,
      onPc,
    };
  };
  const own = hasOwnArc(pc) ? [view(pc, true)] : [];
  return [...own, ...rows.filter((r) => r.type === "pc_arc" && r.fields.pc === pc.id).map((r) => view(r, false))];
}

/** Index of a stage on the five-step track (0 when unset). */
export const stageIndex = (stage: string) => Math.max(0, ARC_STAGES.indexOf(stage as (typeof ARC_STAGES)[number]));

/** A question for the missing half; `n` picks one (a d20 roll, or any number). */
export function leadingQuestion(missing: ArcView["missing"], n: number): string {
  const pool = LEADING_QUESTIONS.filter((x) => missing === "both" || missing === null || x.finds === missing);
  return pool[((Math.floor(n) % pool.length) + pool.length) % pool.length].q;
}

export const plainMentions = (v: string) => v.replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1");

/** One prep line per PC for step 2: what the arc is, what's missing, who needs the spotlight. */
export function arcLines(pcs: StoryRow[], needsMoment: Set<string> = new Set()): { text: string; warn?: string }[] {
  return pcs.map((pc) => {
    const a = arcView(pc);
    const parts = [
      a.type ? ARC_TYPES[a.type].label : null,
      a.obstacle ? `vs ${plainMentions(a.obstacle)}` : null,
      a.struggle ? `struggles with ${plainMentions(a.struggle)}` : null,
      a.stage || null,
    ].filter(Boolean);
    const warn = [needsMoment.has(pc.id) ? "needs a spotlight moment" : null, a.missing && parts.length ? `no ${a.missing === "both" ? "obstacle or struggle" : a.missing} yet` : null]
      .filter(Boolean)
      .join(" · ");
    return { text: `${pc.name}: ${parts.length ? parts.join(" · ") : "no arc yet"}`, warn: warn || undefined };
  });
}

// Faction tracker ---------------------------------------------------------------------------

export type FactionGoals = { long: string; mid: string; short: string[]; missing: number };

export function factionGoals(f: StoryRow): FactionGoals {
  const short = [f.fields.goal_short_1, f.fields.goal_short_2].map((g) => (g ?? "").trim());
  const long = (f.fields.goal ?? "").trim();
  const mid = (f.fields.goal_mid ?? "").trim();
  const missing = [long, mid, ...short].filter((g) => !g).length;
  return { long, mid, short, missing };
}

/** Prep step 3: each faction's next move, active ones first. */
export function factionLines(factions: StoryRow[]): { text: string; warn?: string }[] {
  return factions
    .filter((f) => f.status !== "destroyed")
    .map((f) => {
      const g = factionGoals(f);
      const next = g.short.find(Boolean) || g.mid || g.long;
      const power = Number(f.fields.power) || 0;
      return {
        f,
        power,
        line: {
          text: `${f.name}${f.fields.role ? ` (${f.fields.role})` : ""}: ${next ? `working on ${plainMentions(next)}` : "no goals yet"}`,
          warn: g.missing ? `${g.missing} goal${g.missing === 1 ? "" : "s"} missing` : undefined,
        },
      };
    })
    .sort((a, b) => b.power - a.power || a.f.name.localeCompare(b.f.name))
    .map((x) => x.line);
}

/** Warnings for the tracker: the books want some factions opposed to each other. */
export function trackerWarnings(factions: StoryRow[]): string[] {
  const live = factions.filter((f) => f.status !== "destroyed");
  const out: string[] = [];
  if (live.length >= 2 && !live.some((f) => (f.fields.rivals ?? "").trim())) out.push("No faction has a rival yet. Some should oppose each other.");
  if (live.length >= 2 && !live.some((f) => f.fields.role === "antagonist")) out.push("No faction is set as an antagonist.");
  return out;
}

export const ARCHETYPE_HINT: Record<string, string> = {
  government: "Keeps itself going and keeps the peace. Backs the status quo and pushes back on anything that upsets it.",
  labor: "Guilds and unions. Rarely the party's exact goals, but close enough to lend a hand.",
  crime: "Wants money and power. What they do is dull; how they do it is the story.",
  religion: "Serves its faith and spreads it. Goals vary with the god, and can get very personal for a PC.",
  other: "",
};

/** Where a PC's arc AI options open: an empty div the Character Arcs sheet renders across the row (note #482). */
export const arcTraySlot = (pcId: string) => `arc-tray-${pcId}`;

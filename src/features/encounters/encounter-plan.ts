// "Make it interesting with AI" laid out as the fight's flow (note #429). Pure, so it is unit-tested.

export type EncounterPlan = {
  /** What the enemies want right now. */
  why: string;
  /** Features of the ground, each "Name: what it does in the fight". */
  terrain: { name: string; effect: string }[];
  /** Round 1: where everyone is and what the enemies do first. */
  opening: string;
  /** What changes mid-fight, and on which round. */
  twist: { round: number; text: string };
  /** When the enemies break, flee or give up. */
  breaks: string;
  /** How the party can end it without killing everyone. */
  win: string;
  /** What the DM reads to the players for each step: only what the characters can sense (Carter, #429 pick). */
  say: { ground: string; opening: string; twist: string; breaks: string };
};

const SAY_HINT =
  "One to three sentences the DM reads aloud to the players: only what their characters can see, hear, smell or feel, in vivid plain words. Never name a monster they haven't seen, and never reveal abilities, plans, numbers, terrain rules or anything hidden (show black water, not 'difficult terrain that hides ghouls').";

/** The fields the AI fills, in the order the fight runs. */
export const PLAN_ASK = [
  { key: "why", label: "Why they're here", hint: "One sentence: what the enemies want right now, tied to the campaign by name." },
  { key: "terrain", label: "The ground", hint: "Two or three features, one per line, each as 'Name: what it does in the fight' (cover, height, hazard, something to grab), under 20 words each." },
  { key: "opening", label: "Round 1", hint: "One or two sentences: where the enemies start and what they do first, using the terrain." },
  { key: "twist", label: "The twist", hint: "Start with the round it happens, like 'Round 2: '. Then one or two sentences: what changes and how it changes the fight." },
  { key: "breaks", label: "When it breaks", hint: "One sentence: the moment the enemies flee, surrender or change plan (a number of them down, a leader hurt, an objective lost)." },
  { key: "win", label: "Another way to win", hint: "One or two sentences: how the party can end it without killing everyone (a bargain, a rout, an objective), and what it takes." },
  { key: "say_ground", label: "Read aloud: the place", hint: `${SAY_HINT} Describe the place as they arrive.` },
  { key: "say_opening", label: "Read aloud: round 1", hint: `${SAY_HINT} Describe the moment the fight starts.` },
  { key: "say_twist", label: "Read aloud: the twist", hint: `${SAY_HINT} Describe the change as it happens.` },
  { key: "say_breaks", label: "Read aloud: when it breaks", hint: `${SAY_HINT} Describe the enemies giving way.` },
] as const;

/** Longest one part may be, so the whole plan fits the encounter notes' 8,000 characters. */
const PART_MAX = 700;
const first = (o: Record<string, string[]>, k: string) => (o[k]?.[0] ?? "").trim().slice(0, PART_MAX);

/** The AI's answers (key → options) as a plan. Missing pieces come back empty. */
export function readPlan(o: Record<string, string[]>): EncounterPlan {
  const terrain = first(o, "terrain")
    .split(/\n+/)
    .map((l) => l.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((l) => l.slice(0, 300))
    .map((l) => {
      const m = l.match(/^([^:]{1,60}):\s*(.+)$/);
      return m ? { name: m[1].trim(), effect: m[2].trim() } : { name: "", effect: l };
    });
  const tw = first(o, "twist");
  const m = tw.match(/^\s*(?:on\s+)?round\s+(\d+)\s*[:.,—–-]\s*/i);
  return {
    why: first(o, "why"),
    terrain,
    opening: first(o, "opening").replace(/^\s*round\s+1\s*[:.,—–-]\s*/i, ""),
    twist: { round: m ? Math.min(10, Math.max(1, Number(m[1]))) : 2, text: m ? tw.slice(m[0].length).trim() : tw },
    breaks: first(o, "breaks"),
    win: first(o, "win"),
    say: { ground: first(o, "say_ground"), opening: first(o, "say_opening"), twist: first(o, "say_twist"), breaks: first(o, "say_breaks") },
  };
}

/** The plan as plain text for the encounter's DM notes, in fight order. */
export function planNotes(p: EncounterPlan): string {
  const say = (t: string) => (t ? `\n  Read aloud: "${t}"` : "");
  return [
    p.why && `Why they're here: ${p.why}`,
    p.terrain.length ? `The ground:${say(p.say.ground)}\n${p.terrain.map((t) => `- ${t.name ? `${t.name}: ` : ""}${t.effect}`).join("\n")}` : "",
    p.opening && `Round 1: ${p.opening}${say(p.say.opening)}`,
    p.twist.text && `Round ${p.twist.round} twist: ${p.twist.text}${say(p.say.twist)}`,
    p.breaks && `When it breaks: ${p.breaks}${say(p.say.breaks)}`,
    p.win && `Another way to win: ${p.win}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export const hasPlan = (p: EncounterPlan) => !!(p.why || p.terrain.length || p.opening || p.twist.text || p.breaks || p.win);

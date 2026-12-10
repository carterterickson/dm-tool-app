// Start a campaign (Stage 9, flows workshop Q5/Q28). Pure, so unit-tested.
import { DEFAULT_SECTIONS, newId, type Prep } from "@/features/sessions/prep";

export const PATHS = [
  { key: "solo", label: "Just me", hint: "You set it up and the first session starts the story. Good for one-shots and short games." },
  { key: "table", label: "With my players", hint: "You build it together first: pitch and safety, then world pieces, goals and party links." },
] as const;
export type StartPath = (typeof PATHS)[number]["key"];

export const DAYS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"] as const;

export const CADENCES = [
  { key: "weekly", label: "Every week" },
  { key: "biweekly", label: "Every other week" },
  { key: "monthly", label: "Once a month" },
  { key: "loose", label: "When we can" },
] as const;

export const readPath = (v: unknown): StartPath | null => (v === "solo" || v === "table" ? v : null);

/** "Fridays at 7:00 PM, every other week" from the guide's fields. Empty when nothing is set. */
export function scheduleLine(f: Record<string, string>): string {
  const day = DAYS.find((d) => d === f.play_day);
  const time = /^\d{2}:\d{2}$/.test(f.play_time ?? "") ? clock(f.play_time) : "";
  const cad = CADENCES.find((c) => c.key === f.cadence)?.label.toLowerCase();
  const when = [day, time && `at ${time}`].filter(Boolean).join(" ");
  return [when, cad].filter(Boolean).join(", ");
}

function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Part 1 and Part 2 of the first meeting with players (session −1 and session 0). */
export const MEETING = {
  before: {
    title: "Part 1 · Before characters",
    short: "Session −1",
    items: ["Pitch the campaign in one sentence", "Agree on the tone", "Lines and veils, and how anyone can pause a scene", "House rules and character creation rules"],
  },
  build: {
    title: "Part 2 · Build together",
    short: "Session 0",
    items: [
      "Each player adds world pieces (a faction, NPCs, places). You approve each one",
      "Each character gets a short, mid and long-term goal",
      "Party links: how each character knows at least one other",
      "One world question for each player",
      "Schedule and how we handle absences",
    ],
  },
} as const;

type Planned = { title: string; prep: Prep };

const sections = (parts: (typeof MEETING)[keyof typeof MEETING][]): Prep => ({
  sections: [
    ...parts.map((p, i) => ({
      key: i === 0 ? "session_zero" : `session_zero_${i + 1}`,
      title: p.title,
      hint: "Talk through each one; tick it when done",
      items: p.items.map((text) => ({ id: newId(), text, done: false })),
    })),
    ...DEFAULT_SECTIONS.map((s) => ({ ...s, hidden: true, items: [] })),
  ],
});

/** One meeting in two parts, or two meetings. The one-meeting title matches the setup wizard's, so neither makes a second. */
/** A setup meeting (session −1 or session zero), not a play session. */
export function isMeetingTitle(title: string | null | undefined): boolean {
  const t = (title ?? "").trim();
  return t === "Session zero" || t.startsWith("Session −1");
}

export function meetingPlan(split: boolean): Planned[] {
  if (!split) return [{ title: "Session zero", prep: sections([MEETING.before, MEETING.build]) }];
  return [
    { title: "Session −1: pitch and safety", prep: sections([MEETING.before]) },
    { title: "Session zero", prep: sections([MEETING.build]) },
  ];
}

/** Session 1's prep with the start situation as its strong start. */
export function firstSessionPrep(start: string): Prep {
  const text = start.trim().slice(0, 4000);
  // "Strong start" is a step again (Carter, Dec 7), so the start situation lands in it.
  const sections: Prep["sections"] = DEFAULT_SECTIONS.map((s) => ({ ...s, items: s.key === "strong_start" && text ? [{ id: newId(), text, done: false }] : [] }));
  return { sections };
}

/** The "Strong start" step, empty (readPrep always has it; this is for older saved sheets). */
export function strongStartSection(): Prep["sections"][number] {
  const step = DEFAULT_SECTIONS.find((s) => s.key === "strong_start")!;
  return { ...step, items: [] };
}

/** Naming is optional (Carter, card #334): "Sample: The Saltmarch" → "New Saltmarch campaign". */
export function defaultCampaignName(worldName: string): string {
  const short = worldName.replace(/^sample:\s*/i, "").replace(/^the\s+/i, "").trim();
  // campaigns.name holds at most 120 characters.
  return short ? `New ${short.slice(0, 120 - "New  campaign".length).trim()} campaign` : "New campaign";
}

/**
 * What the AI aims for when it writes a start situation (review #408). Built from the strong-start
 * habit already in session prep, plus two ideas Carter likes from the GM's Handbooks: NPCs who
 * want something and act first (Proactive Roleplaying), and openings tied to what the players
 * brought to the table (Collaborative Campaign Design). Kept under the 800-character hint limit.
 */
export const START_HINT =
  "Session 1's opening scene, built straight out of the pitch. Start in motion: where the characters are and what just went wrong. One named NPC who wants something is already acting on it. End on a clear choice the party must make right now, not a cutscene. If player characters exist, hook at least one by their goal, bond or backstory. Use a place from the campaign if one fits. Read-aloud friendly: concrete sights and sounds, no more than four short sentences after the summary.";

export type StartStep = { key: "invite" | "pitch" | "start" | "name" | "meeting" | "run"; title: string; done: boolean };

/**
 * The start path's steps in order, for the start page and for Home's Next up (first-time review,
 * choice 1 A: one guided path). "run" is the hand-off, never counted as a step to finish.
 */
export function startSteps(s: { path: StartPath; invites: number; pitch: string; hasFirstSession: boolean; hasMeeting: boolean; named: boolean }): StartStep[] {
  const invite: StartStep = { key: "invite", title: s.path === "solo" ? "Invite your players (optional)" : "Invite your players", done: s.invites > 0 };
  const name: StartStep = { key: "name", title: "Name it (optional)", done: s.named };
  return s.path === "solo"
    ? [invite, { key: "pitch", title: "Pitch it in one sentence", done: !!s.pitch.trim() }, { key: "start", title: "Start situation, then prep session 1", done: s.hasFirstSession }, name]
    : [invite, { key: "meeting", title: "Plan the first meeting", done: s.hasMeeting }, name, { key: "run", title: "At the table", done: false }];
}

/** The next start step that matters: optional steps come last, and "run" never counts. */
export function nextStartStep(steps: StartStep[]): StartStep | null {
  const open = steps.filter((x) => !x.done && x.key !== "run");
  return open.find((x) => !x.title.endsWith("(optional)")) ?? open[0] ?? null;
}

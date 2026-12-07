// Start a campaign (Stage 9, flows workshop Q5/Q28). Pure, so unit-tested.
import { DEFAULT_SECTIONS, LEGACY_SECTIONS, newId, type Prep } from "@/features/sessions/prep";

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
  const sections: Prep["sections"] = DEFAULT_SECTIONS.map((s) => ({ ...s, items: [] }));
  // Stage 3 retired "Strong start" from the default sheet; it still shows under
  // "Other notes" while it holds items, so the start situation lands there.
  if (text) sections.push({ ...strongStartSection(), items: [{ id: newId(), text, done: false }] });
  return { sections };
}

/** The retired "Strong start" section, empty. */
export function strongStartSection(): Prep["sections"][number] {
  const legacy = LEGACY_SECTIONS.find((s) => s.key === "strong_start")!;
  return { ...legacy, items: [] };
}

/** Naming is optional (Carter, card #334): "Sample: The Saltmarch" → "New Saltmarch campaign". */
export function defaultCampaignName(worldName: string): string {
  const short = worldName.replace(/^sample:\s*/i, "").replace(/^the\s+/i, "").trim();
  // campaigns.name holds at most 120 characters.
  return short ? `New ${short.slice(0, 120 - "New  campaign".length).trim()} campaign` : "New campaign";
}

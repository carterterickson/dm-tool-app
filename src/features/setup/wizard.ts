// Spiral campaign setup (F-02.01): start small, the way Sly Flourish and Monte Cook teach it.
// Pure helpers: what each step creates. The wizard UI and server action use them.

import { DEFAULT_SECTIONS, newId, type Prep } from "@/features/sessions/prep";

export type Named = { name: string; note: string };

export type SetupDraft = {
  pitch: string;
  /** The campaign's title, picked near the end once its story is clear (note on #232). */
  name: string;
  truths: string;
  town: { name: string; aspects: string; npcs: Named[] };
  sites: Named[];
  fronts: { name: string; goal: string; doom: string }[];
  agenda: string[];
};

export const STEPS = [
  { key: "pitch", title: "Pitch", hint: "One sentence your players will remember." },
  { key: "truths", title: "Truths", hint: "3 to 7 things everyone at the table knows about this world." },
  { key: "town", title: "Starting place", hint: "Where the first session opens: three vivid details and three people." },
  { key: "sites", title: "Adventure sites", hint: "Three places nearby, each with one hook." },
  { key: "fronts", title: "Threats", hint: "Up to three dangers, and what happens if nobody acts." },
  { key: "name", title: "Name it", hint: "Now that you know what it's about, give it a title." },
  { key: "zero", title: "Session zero", hint: "Pick the agenda. It becomes your first session's prep sheet." },
  { key: "later", title: "Expand later", hint: "Optional. Fill these in when the story needs them." },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];

export const PITCH_EXAMPLES = [
  "Smugglers in a drowning port city uncover who is selling the tides.",
  "The old king is dead, and every heir has hired the party.",
  "A plague of silence spreads from the monastery on the hill.",
];

export const AGENDA = [
  "Pitch, tone and the truths",
  "Lines and veils; how we pause a scene",
  "House rules and character creation rules",
  "Make characters together",
  "How the characters know each other",
  "A world question for each player",
  "Schedule, snacks and absences",
];

export const LATER = [
  { key: "cosmos", label: "Cosmology", hint: "Planes, gods' homes, what happens after death" },
  { key: "timeline", label: "History", hint: "The few events that still matter today" },
  { key: "pantheon", label: "Religions", hint: "Gods and who worships them" },
  { key: "peoples", label: "Cultures", hint: "Peoples, names and customs" },
  { key: "calendar", label: "Calendar", hint: "Months, holidays, moons" },
] as const;

const blank = (): Named => ({ name: "", note: "" });

export function emptyDraft(): SetupDraft {
  return {
    pitch: "",
    name: "",
    truths: "",
    town: { name: "", aspects: "", npcs: [blank(), blank(), blank()] },
    sites: [blank(), blank(), blank()],
    fronts: [{ name: "", goal: "", doom: "" }],
    agenda: [...AGENDA],
  };
}

/** Restore a saved draft, keeping only the expected shape. */
export function readDraft(raw: unknown): SetupDraft {
  const d = emptyDraft();
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Partial<SetupDraft>;
  const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
  const named = (v: unknown, n: number): Named[] => {
    const list = Array.isArray(v) ? v : [];
    return Array.from({ length: n }, (_, i) => ({ name: str(list[i]?.name, 200), note: str(list[i]?.note, 500) }));
  };
  const fronts = Array.isArray(r.fronts) ? r.fronts.slice(0, 3) : [];
  return {
    pitch: str(r.pitch, 300),
    name: str(r.name, 120),
    truths: str(r.truths, 8000),
    town: { name: str(r.town?.name, 200), aspects: str(r.town?.aspects), npcs: named(r.town?.npcs, 3) },
    sites: named(r.sites, 3),
    fronts: fronts.length ? fronts.map((f) => ({ name: str(f?.name, 200), goal: str(f?.goal, 500), doom: str(f?.doom, 1000) })) : d.fronts,
    agenda: Array.isArray(r.agenda) ? r.agenda.filter((a): a is string => typeof a === "string").slice(0, 20) : d.agenda,
  };
}

/** Non-empty lines, bullets and numbering stripped. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s*/, "").trim())
    .filter(Boolean);
}

/** One entity the wizard creates. */
export type Create = { type: string; name: string; summary: string; tags: string[]; fields: Record<string, string> };

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** What a step writes. Steps with nothing filled in create nothing. */
export function createsFor(step: StepKey, d: SetupDraft): Create[] {
  const tag = ["setup"];
  switch (step) {
    case "truths":
      return lines(d.truths)
        .slice(0, 7)
        .map((t) => ({ type: "lore", name: short(t, 80), summary: short(t, 500), tags: [...tag, "truth"], fields: {} }));
    case "town": {
      const npcs = d.town.npcs.filter((n) => n.name.trim());
      const out: Create[] = [];
      if (d.town.name.trim())
        out.push({
          type: "location",
          name: d.town.name.trim(),
          summary: lines(d.town.aspects)[0] ?? "Where the campaign starts",
          tags: [...tag, "starting-place"],
          fields: { aspects: lines(d.town.aspects).slice(0, 3).join("\n"), who: npcs.map((n) => n.name.trim()).join(", ") },
        });
      for (const n of npcs) out.push({ type: "npc", name: n.name.trim(), summary: n.note.trim(), tags: tag, fields: { role: n.note.trim() } });
      return out;
    }
    case "sites":
      return d.sites
        .filter((s) => s.name.trim())
        .map((s) => ({ type: "location", name: s.name.trim(), summary: s.note.trim() || "Adventure site", tags: [...tag, "adventure-site"], fields: {} }));
    case "fronts":
      return d.fronts
        .filter((f) => f.name.trim())
        .slice(0, 3)
        .map((f) => ({ type: "front", name: f.name.trim(), summary: f.goal.trim(), tags: tag, fields: { impulse: f.goal.trim(), doom: f.doom.trim() } }));
    default:
      return [];
  }
}

/** First session's prep: the chosen agenda on top, the usual sections hidden until needed. */
export function sessionZeroPrep(agenda: string[]): Prep {
  return {
    sections: [
      { key: "session_zero", title: "Session zero agenda", hint: "Talk through each one; tick it when done", items: agenda.map((text) => ({ id: newId(), text, done: false })) },
      ...DEFAULT_SECTIONS.map((s) => ({ ...s, hidden: true, items: [] })),
    ],
  };
}

/** How far along the wizard is: steps saved or skipped, out of the steps that need an answer. */
export function progress(done: StepKey[]): { done: number; total: number } {
  const needed = STEPS.filter((s) => s.key !== "later");
  return { done: needed.filter((s) => done.includes(s.key)).length, total: needed.length };
}

// Session −1/0, guided (book plan stage 3): build the world together in six steps, following
// Carter's notes from the GM's Handbook of Collaborative Campaign Design. Our own wording; pure.
import { listLines } from "./zero";

export type BuildKind = "faction" | "npc" | "location";

export type BuildStep = {
  key: string;
  title: string;
  minutes: number;
  /** What the table does, in order. */
  how: string[];
  /** What each player brings to this step, shown on their phone too. */
  each?: string;
  /** Guide fields this step writes. */
  fields: { key: string; label: string; hint: string; rows: number }[];
};

export const BUILD_STEPS: BuildStep[] = [
  {
    key: "givens",
    title: "Givens",
    minutes: 10,
    how: ["Say what is already true before anyone invents anything.", "List existing factions, people and places, house rules, and the books or materials you'll use."],
    fields: [{ key: "givens", label: "Givens", hint: "The capital fell ten years ago", rows: 5 }],
  },
  {
    key: "genre",
    title: "Genre statement",
    minutes: 15,
    how: [
      "Each player names 2 favorite stories from any medium and what they love about each.",
      "Look for what the favorites share, then write one sentence the table can act on.",
      "Give the campaign a working name.",
    ],
    each: "2 favorite stories, and what you love about each",
    fields: [
      { key: "genre_favorites", label: "Favorites", hint: "Jo · The Witcher · hard choices with no clean answer", rows: 5 },
      { key: "genre", label: "Genre statement", hint: "A swampy port where every debt comes due, and the PCs decide who pays.", rows: 2 },
      { key: "genre_name", label: "Working name", hint: "Salt and Ash", rows: 1 },
    ],
  },
  {
    key: "features",
    title: "Setting features",
    minutes: 15,
    how: ["Each player adds at least 2 features: odd physics, geography, special materials, strange customs.", "Read the genre statement back. Cut or change any feature that pulls against it."],
    each: "2 setting features",
    fields: [{ key: "features", label: "Setting features", hint: "The tide never fully goes out", rows: 6 }],
  },
  {
    key: "cast",
    title: "Factions, NPCs and places",
    minutes: 30,
    how: [
      "Each player makes 1 faction with one fact about it. Some factions should oppose each other.",
      "Each player makes 2 NPCs with 2 or 3 facts, each tied to a faction (1 or 2 NPCs per faction).",
      "Each player makes 2 places, tied to the facts, factions and NPCs already on the table.",
    ],
    each: "1 faction, 2 NPCs and 2 places",
    fields: [],
  },
  {
    key: "conflicts",
    title: "Conflicts",
    minutes: 15,
    how: ["Each player names 1 or 2 conflicts using what the table made: a faction against a faction, an NPC against a place, a feature that causes trouble."],
    each: "1 or 2 conflicts",
    fields: [{ key: "conflicts", label: "Conflicts", hint: "The Tide Guild wants the old lighthouse the Fenmoor council just sold", rows: 6 }],
  },
  {
    key: "pick",
    title: "Pick where to start",
    minutes: 5,
    how: ["Pick about 3 conflicts to start the campaign with. Park the rest.", "Choose one for session 1.", "Each player then starts their Character Arc: an obstacle in this world and a struggle inside them."],
    fields: [],
  },
];

export const BUILD_MINUTES = BUILD_STEPS.reduce((n, s) => n + s.minutes, 0);

/** How many of each the table should make: the books ask for "each" per player. */
export function castTargets(players: number): Record<BuildKind, number> {
  const n = Math.max(1, players);
  return { faction: n, npc: n * 2, location: n * 2 };
}

export const KIND_LABEL: Record<BuildKind, { one: string; many: string }> = {
  faction: { one: "Faction", many: "Factions" },
  npc: { one: "NPC", many: "NPCs" },
  location: { one: "Place", many: "Places" },
};

/** Conflicts the table picked, kept only while they are still on the list. */
export function pickedConflicts(fields: Record<string, string>): string[] {
  const all = new Set(listLines(fields.conflicts));
  return listLines(fields.conflicts_picked).filter((c) => all.has(c));
}

export function togglePick(fields: Record<string, string>, conflict: string): string {
  const cur = pickedConflicts(fields);
  return (cur.includes(conflict) ? cur.filter((c) => c !== conflict) : [...cur, conflict]).join("\n");
}

export type CastRow = { id: string; name: string; type: string; summary: string; fields: Record<string, string> };

/** Whether a step has anything in it yet, for the step list. */
export function stepDone(key: string, fields: Record<string, string>, cast: CastRow[]): boolean {
  if (key === "cast") return cast.length > 0;
  if (key === "pick") return pickedConflicts(fields).includes((fields.session_one ?? "").trim());
  const step = BUILD_STEPS.find((s) => s.key === key);
  return !!step?.fields.some((f) => fields[f.key]?.trim());
}

/** Warnings the books care about: opposing factions, NPCs tied to factions, a pick for session 1. */
export function castWarnings(cast: CastRow[]): string[] {
  const factions = cast.filter((c) => c.type === "faction");
  const npcs = cast.filter((c) => c.type === "npc");
  const out: string[] = [];
  if (factions.length >= 2 && !factions.some((f) => (f.fields.rivals ?? "").trim())) out.push("No faction opposes another yet. Pick two that want the same thing.");
  const loose = npcs.filter((n) => !(n.fields.member_of ?? "").trim()).length;
  if (loose) out.push(`${loose} NPC${loose === 1 ? " has" : "s have"} no faction yet.`);
  return out;
}

/** Guide fields the build steps own. The guide form never writes these, so neither form undoes the other. */
export const BUILD_KEYS = [...BUILD_STEPS.flatMap((s) => s.fields.map((f) => f.key)), "conflicts_picked", "session_one"];

/**
 * Merge one form's save into the stored guide fields: only `keys` the form submitted change, and a
 * submitted key with no cleaned value is removed, so clearing a box sticks.
 */
export function mergeGuideFields(cur: Record<string, string>, submitted: Record<string, string>, cleaned: Record<string, string>, keys: (k: string) => boolean): Record<string, string> {
  const out = { ...cur };
  for (const k of Object.keys(submitted)) {
    if (!keys(k)) continue;
    if (cleaned[k]) out[k] = cleaned[k];
    else delete out[k];
  }
  return out;
}

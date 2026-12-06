// Session −1/0 AI help (Carter's note #226): what to ask the AI for at each build step. Pure, so it is unit-tested.
import { listLines } from "@/features/zero/zero";

export const ZERO_KINDS = ["genre", "name", "features", "conflicts", "faction", "npc", "location"] as const;
export type ZeroKind = (typeof ZERO_KINDS)[number];

/** What one option should be, per kind. */
export const ZERO_ASK: Record<ZeroKind, string> = {
  genre:
    "a genre statement in `text`: one sentence the table can act on, built from what the players' favorite stories share; leave `title` empty",
  name: "a working name for the campaign in `title`, 1 to 4 words, and in `text` one short line on why it fits the genre statement",
  features: "a setting feature: one line of odd physics, geography, a special material or a strange custom that fits the genre statement",
  conflicts:
    "a conflict: one line that sets two things the table already made against each other (faction against faction, an NPC against a place, a feature that causes trouble), naming them",
  faction: "a faction: its name in `title`, and one fact about it in `text`; it should want something another faction wants",
  npc: "an NPC: name in `title`, and 2 or 3 short facts in `text`, one per line, with one tying them to an existing faction by name",
  location: "a place: name in `title`, and 1 or 2 lines in `text` on what it is and how it ties to factions, NPCs or features already on the table",
};

export const ZERO_LABEL: Record<ZeroKind, string> = {
  genre: "genre statements",
  name: "working names",
  features: "setting features",
  conflicts: "conflicts",
  faction: "factions",
  npc: "NPCs",
  location: "places",
};

export type ZeroContext = {
  kind: ZeroKind;
  fields: Record<string, string>;
  cast: { type: string; name: string; summary: string }[];
  /** What the DM typed so far for a faction, NPC or place, to build on. */
  draft?: { name: string; facts: string };
  previous?: string[];
};

const bullets = (v: string | undefined, max = 20) =>
  listLines(v)
    .slice(0, max)
    .map((l) => `- ${l.slice(0, 300)}`)
    .join("\n");

/** The user prompt for one session zero suggestion call. Everything is trimmed so the prompt stays small. */
export function zeroPrompt(c: ZeroContext, count = 3): string {
  const f = c.fields;
  const castLines = c.cast
    .slice(0, 40)
    .map((e) => `- ${e.type === "location" ? "place" : e.type}: ${e.name.slice(0, 120)}${e.summary ? `, ${e.summary.slice(0, 200)}` : ""}`)
    .join("\n");
  return [
    "The table is building a new campaign world together at session zero, step by step.",
    f.givens?.trim() ? `Givens (already true):\n${bullets(f.givens)}` : "",
    f.genre_favorites?.trim() ? `Players' favorite stories and what they love about them:\n${bullets(f.genre_favorites)}` : "",
    f.genre?.trim() ? `Genre statement: ${f.genre.trim().slice(0, 400)}${f.genre_name?.trim() ? ` (working name: ${f.genre_name.trim().slice(0, 80)})` : ""}` : "",
    f.features?.trim() ? `Setting features:\n${bullets(f.features)}` : "",
    castLines ? `Factions, NPCs and places so far:\n${castLines}` : "",
    f.conflicts?.trim() ? `Conflicts already listed:\n${bullets(f.conflicts)}` : "",
    c.draft && (c.draft.name.trim() || c.draft.facts.trim()) ? `The DM has started this one, build on it: ${c.draft.name.trim().slice(0, 120)}${c.draft.facts.trim() ? `. ${c.draft.facts.trim().slice(0, 600)}` : ""}` : "",
    `Give ${count} clearly different options, each ${ZERO_ASK[c.kind]}. Reuse names already on the table, never contradict them, and don't repeat anything already listed.`,
    c.previous?.length ? `Earlier options, make the new ones different:\n${c.previous.slice(0, 6).map((p, i) => `#${i + 1} ${p.slice(0, 300)}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Why a step can't ask yet, so the button can say what to fill in first. */
export function zeroNeeds(kind: ZeroKind, fields: Record<string, string>): string | null {
  if (kind === "genre" && !fields.genre_favorites?.trim()) return "Add the players' favorite stories first.";
  if (kind === "name" && !fields.genre?.trim()) return "Write or pick a genre statement first.";
  if (kind === "conflicts" && !fields.genre?.trim() && !fields.features?.trim()) return "Add a genre statement or setting features first.";
  return null;
}

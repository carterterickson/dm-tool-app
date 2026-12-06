// Idea intake (prep plan flow 2): capture with a source, develop, give it one home, resurface
// on the idea shelf in prep step 4. Pure, so unit-tested.
import { ideaToPrepLine } from "./triage";

export const SOURCES = [
  { key: "mine", label: "My idea" },
  { key: "player", label: "A player asked" },
  { key: "table", label: "Came up at the table" },
] as const;
export type Source = (typeof SOURCES)[number]["key"];

export const DEVELOP = [
  { key: "who", label: "Who is involved?" },
  { key: "what", label: "What happens?" },
  { key: "where", label: "Where?" },
  { key: "why", label: "Why should the PCs care?" },
  { key: "how", label: "How do the PCs run into it?" },
  { key: "ignored", label: "What happens if the PCs ignore it?" },
] as const;

/** Where an idea can live. Prep homes add a line to a session's prep step. */
export const HOMES = [
  { key: "secret", label: "A secret or clue", section: "secrets", prefix: "" },
  { key: "bang", label: "A bang for next session", section: "world_turn", prefix: "Bang: " },
  { key: "background", label: "A background event", section: "world_turn", prefix: "Background: " },
  { key: "scenario", label: "A mini-scenario", section: "scenes", prefix: "" },
  { key: "start", label: "The strong start", section: "strong_start", prefix: "" },
  { key: "npc", label: "An NPC to prep", section: "npcs", prefix: "" },
  { key: "place", label: "A place to prep", section: "locations", prefix: "" },
  { key: "encounter", label: "An encounter or reward", section: "monsters", prefix: "" },
  { key: "arc", label: "A beat in a PC's arc", section: null, prefix: "" },
  { key: "faction", label: "A faction's short-term goal", section: null, prefix: "" },
  { key: "park", label: "Park it for later", section: null, prefix: "" },
] as const;
export type Home = (typeof HOMES)[number]["key"];

export function home(key: string) {
  return HOMES.find((h) => h.key === key) ?? null;
}

const LINE_LABEL: Record<string, string> = { who: "Who", what: "What", where: "Where", why: "Why care", how: "How they meet it", ignored: "If ignored" };

/** One line from an idea every developed answer and where it came from, for a prep step, a hook or a goal. */
export function ideaLine(text: string, fields: Record<string, string> = {}): string {
  const base = ideaToPrepLine(text);
  const extra = DEVELOP.filter((d) => fields[d.key]?.trim()).map((d) => `${LINE_LABEL[d.key]}: ${fields[d.key].trim()}`);
  const from = sourceLabel(fields);
  return [base, ...extra, from].filter(Boolean).join(" · ");
}

/** The developed answers and source as Markdown lines, so they survive a merge or a filing. */
export function ideaNotes(fields: Record<string, string> = {}): string {
  const from = fields.source === "player" ? fields.from?.trim() || "a player" : fields.source === "table" ? "the table" : null;
  const lines = DEVELOP.filter((d) => fields[d.key]?.trim()).map((d) => `- **${LINE_LABEL[d.key]}:** ${fields[d.key].trim()}`);
  if (from) lines.push(`- **From:** ${from}`);
  return lines.join("\n");
}

/** How long a placed line can be: a prep item, or a faction's short-term goal. */
export const LINE_MAX = { prep: 4000, goal: 400 } as const;

export function sourceLabel(fields: Record<string, string>): string | null {
  if (fields.source === "player") return fields.from ? `Request from ${fields.from}` : "Player request";
  if (fields.source === "table") return "From the table";
  return null;
}

const lowerFirst = (s: string | null) => (s ? s[0].toLowerCase() + s.slice(1) : null);

export type ShelfIdea = { id: string; name: string; fields: Record<string, string> };

/** Prep step 4: parked ideas first, then player requests, then the rest. At most 8. */
export function shelfLines(ideas: ShelfIdea[]): { text: string; warn?: string }[] {
  const rank = (i: ShelfIdea) => (i.fields.parked ? 0 : i.fields.source === "player" ? 1 : 2);
  return [...ideas]
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 8)
    .map((i) => ({
      text: i.name,
      warn: [i.fields.parked ? "parked" : null, lowerFirst(sourceLabel(i.fields))].filter(Boolean).join(" · ") || undefined,
    }));
}

/** The next empty short-term goal slot on a faction, or null when both are taken. */
export function freeShortGoal(fields: Record<string, string>): "goal_short_1" | "goal_short_2" | null {
  if (!fields.goal_short_1?.trim()) return "goal_short_1";
  if (!fields.goal_short_2?.trim()) return "goal_short_2";
  return null;
}

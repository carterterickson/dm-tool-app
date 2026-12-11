import { DUNGEON_TYPES } from "@/features/dungeons/types";
import { M3_TYPES } from "@/features/story/types";

// Built-in entity types and their short templates (T-01.01.02, T-01.02.02–06).
// Each template has 3–6 prompted fields. `dm: true` fields are DM-only and are stored in
// entity_secrets, never in the player-safe entities row.

import { withWorldbuilding } from "@/features/worldbuilding/types";
import { isFormula } from "@/lib/dice";
import { blockFields } from "@/features/blocks/catalog";

/**
 * Field types (T-01.02.01). Values are stored as strings in the entity's `fields`:
 * multi = "a, b", check = "yes", date = free text in the world's calendar, clock = "2/6",
 * image = an https URL, dice = a formula like "2d6+3".
 */
export type FieldKind = "text" | "long" | "select" | "multi" | "number" | "link" | "dice" | "date" | "check" | "image" | "clock";

export type FieldDef = {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  dm?: boolean;
  options?: string[];
  /** Select fields: show the options under headings (a grouped dropdown). */
  groups?: { label: string; options: string[] }[];
  /** Select fields: offer "Something else…" and keep any short text the DM writes. */
  other?: boolean;
  /** Select fields: picking an option fills this other field, if it is still empty. */
  fills?: { field: string; values: Record<string, string> };
  /** For link fields: which entity types it can point to. */
  linkTypes?: string[];
  /** Blocks only: the field belongs to these types or "type/variant" pairs (see features/blocks/catalog.ts). */
  onlyFor?: string[];
  /** Kept and saved, but edited by its own tool (a block's scene map), never as a form box. */
  hidden?: boolean;
  /** Longest saved value; 4000 when not set. */
  max?: number;
};

export type TypeDef = {
  key: string;
  label: string;
  plural: string;
  /** One or two letters shown as the type badge. */
  badge: string;
  /** Lore lives in the world; story types live in one campaign. */
  scope: "world" | "campaign";
  statuses: string[];
  fields: FieldDef[];
  summaryHint: string;
};

const npcStatuses = ["alive", "dead", "missing", "unknown"];

export const TYPES: TypeDef[] = withWorldbuilding([
  {
    key: "npc",
    label: "NPC",
    plural: "NPCs",
    badge: "N",
    scope: "world",
    statuses: npcStatuses,
    summaryHint: "One line: who they are at a glance",
    fields: [
      { key: "role", label: "Role", kind: "text", hint: "Harbormaster, smuggler, priest…" },
      { key: "pronounce", label: "Say it", kind: "text", hint: "How to pronounce the name: “ee-SOLD”" },
      { key: "want", label: "Wants", kind: "text", hint: "What they want right now" },
      { key: "voice", label: "Voice and mannerism", kind: "text", hint: "Gravelly, taps the table, says “friend” a lot" },
      { key: "like", label: "Plays like", kind: "text", hint: "An archetype: “like Han Solo”" },
      { key: "pc_link", label: "Connection to a PC", kind: "link", linkTypes: ["pc"] },
      { key: "member_of", label: "Member of", kind: "link", linkTypes: ["faction"] },
      { key: "rank", label: "Rank", kind: "text", hint: "Captain, initiate, second chair" },
      { key: "relations", label: "Relationships", kind: "long", hint: "One per line: @-mention someone, then sister, rival, owes money, mentor…" },
      { key: "says", label: "Three things they'll say", kind: "long", dm: true, hint: "One line each, in their voice" },
      { key: "pressure", label: "Under pressure they…", kind: "text", dm: true, hint: "Lie, bargain, run, call the guard" },
      { key: "attitude", label: "Attitude to the party", kind: "select", options: ["hostile", "wary", "neutral", "friendly", "allied"], dm: true },
      { key: "attitude_log", label: "Attitude history", kind: "long", dm: true, hint: "Newest first. Filled in when the attitude changes" },
      { key: "secret", label: "Secret", kind: "long", dm: true, hint: "Only you see this" },
    ],
  },
  {
    key: "pc",
    label: "PC",
    plural: "Player characters",
    badge: "PC",
    scope: "campaign",
    statuses: ["active", "absent", "retired", "dead"],
    summaryHint: "Species, class and level, e.g. “Tiefling warlock 3”",
    fields: [
      { key: "player", label: "Player", kind: "text" },
      { key: "ac", label: "AC", kind: "number" },
      { key: "hp_max", label: "Max HP", kind: "number" },
      { key: "init", label: "Initiative bonus", kind: "number" },
      { key: "passive", label: "Passive Perception", kind: "number" },
      { key: "hook", label: "Next hook for this PC", kind: "long", dm: true, hint: "What pulls them in next session" },
      // Dossier and arc (F-03.02, T-03.08.05). All optional.
      { key: "goal_short", label: "Short-term goal", kind: "text", hint: "Something they could get in a session or two" },
      { key: "goal_mid", label: "Mid-term goal", kind: "text", hint: "A step toward what they want most" },
      { key: "goals", label: "Long-term goal", kind: "text", hint: "What they want most" },
      { key: "fears", label: "Flaw and fears", kind: "text", hint: "A flaw is the most common internal struggle: greed, pride, a compulsion" },
      { key: "ties", label: "Ties", kind: "text", hint: "People and places they care about" },
      { key: "relations", label: "Relationships", kind: "long", hint: "One per line: @-mention someone, then sister, rival, owes money, mentor…" },
      { key: "hooks", label: "Backstory hooks", kind: "long", dm: true, hint: "One per line. Start with [planted], [in play] or [paid off]; no tag = unused" },
      { key: "arc_question", label: "Arc question", kind: "text", dm: true, hint: "“Will Mira forgive her father?”" },
      // Character Arcs sheet (GM's Handbook of Proactive Roleplaying): an external obstacle paired with an internal struggle.
      { key: "arc_type", label: "Arc type", kind: "select", dm: true, options: ["destroying", "seeking", "controlling", "connecting"], hint: "What the arc is about: destroy something, find something, control something, or connect with someone" },
      { key: "obstacle", label: "External obstacle", kind: "long", dm: true, hint: "Who or what in the world stands in their way. @-mention it" },
      { key: "struggle", label: "Internal struggle", kind: "text", dm: true, hint: "What inside them makes it hard: guilt, grief, doubt, duty…" },
      { key: "arc_stage", label: "Arc stage", kind: "select", dm: true, options: ["inciting incident", "rising action", "climax", "falling action", "done"] },
      { key: "payoff", label: "Payoff idea", kind: "long", dm: true },
      { key: "dm_secrets", label: "DM-only secrets", kind: "long", dm: true },
      { key: "enjoys", label: "Player enjoys", kind: "text", dm: true, hint: "combat, puzzles, loot, story, talking" },
      { key: "include", label: "Low-pressure ways to include them", kind: "long", dm: true },
    ],
  },
  {
    key: "location",
    label: "Place",
    plural: "Places",
    badge: "P",
    scope: "world",
    statuses: ["intact", "ruined", "lost", "unknown"],
    summaryHint: "One-line vibe",
    fields: [
      { key: "aspects", label: "Three fantastic aspects", kind: "long", hint: "Sights, sounds, smells" },
      { key: "who", label: "Who's here", kind: "text" },
      { key: "hidden", label: "What's hidden", kind: "long", dm: true },
      { key: "image", label: "Picture or map (link)", kind: "image", hint: "https://…" },
    ],
  },
  {
    key: "faction",
    label: "Faction",
    plural: "Factions",
    badge: "F",
    scope: "world",
    statuses: ["active", "weakened", "destroyed", "hidden"],
    summaryHint: "Who they are in one line",
    fields: [
      // Faction tracker (GM's Handbook of Collaborative Campaign Design): identity, area, power, ideology, goals.
      { key: "archetype", label: "Archetype", kind: "select", options: ["government", "labor", "crime", "religion", "other"], dm: true },
      { key: "role", label: "Role in the story", kind: "select", options: ["antagonist", "ally", "in between"], dm: true },
      { key: "goal", label: "Long-term goal", kind: "text" },
      { key: "goal_mid", label: "Mid-term goal", kind: "text", dm: true, hint: "A step toward the long-term goal" },
      { key: "goal_short_1", label: "Short-term goal 1", kind: "text", dm: true, hint: "A step toward the mid-term goal, doable in a few sessions" },
      { key: "goal_short_2", label: "Short-term goal 2", kind: "text", dm: true },
      { key: "area", label: "Area of operation", kind: "text", dm: true, hint: "Where they're most active. @-mention places" },
      { key: "expand", label: "Expanding next into", kind: "text", dm: true },
      { key: "ideology", label: "Ideology", kind: "long", dm: true, hint: "Why they do what they do, and what they believe their role in the world is" },
      { key: "method", label: "Method", kind: "text" },
      { key: "resources", label: "Resources", kind: "text", hint: "What they can bring to bear, and how likely they are to win a fight" },
      { key: "leader", label: "Leader", kind: "link", linkTypes: ["npc"] },
      { key: "plan", label: "Next move if nobody stops them", kind: "long", dm: true },
      // Faction engine (F-07.03). Tiers 1–5, all optional.
      { key: "power", label: "Power", kind: "select", options: ["1", "2", "3", "4", "5"], dm: true },
      { key: "wealth", label: "Wealth", kind: "select", options: ["1", "2", "3", "4", "5"], dm: true },
      { key: "cunning", label: "Cunning", kind: "select", options: ["1", "2", "3", "4", "5"], dm: true },
      { key: "reach", label: "Reach", kind: "select", options: ["1", "2", "3", "4", "5"], dm: true },
      { key: "attitude", label: "Attitude to the party", kind: "select", options: ["hostile", "wary", "neutral", "friendly", "allied"], dm: true, hint: "Moves on its own when renown crosses a band" },
      { key: "attitude_log", label: "Attitude history", kind: "long", dm: true, hint: "Newest first. Filled in when the attitude changes" },
      { key: "goal_clock", label: "Active goal clock", kind: "link", linkTypes: ["clock"], dm: true },
      { key: "rivals", label: "Rivals and enemies", kind: "long", dm: true, hint: "@-mention rival factions, one per line" },
      { key: "allies", label: "Allies", kind: "long", dm: true },
      { key: "assets", label: "Assets", kind: "long", dm: true, hint: "People, places and items they control, one per line" },
      { key: "progress", label: "Plan progress clock", kind: "clock", dm: true, hint: "Filled/segments, e.g. 2/6" },
    ],
  },
  {
    key: "item",
    label: "Item",
    plural: "Items",
    badge: "I",
    scope: "world",
    statuses: ["held", "lost", "destroyed", "hidden"],
    summaryHint: "What it is in one line",
    fields: [
      { key: "does", label: "What it does", kind: "long" },
      { key: "rarity", label: "Rarity", kind: "select", options: ["common", "uncommon", "rare", "very rare", "legendary", "artifact"] },
      { key: "holder", label: "Current holder", kind: "link", linkTypes: ["npc", "pc", "faction"] },
      { key: "attunement", label: "Needs attunement", kind: "check" },
      { key: "damage", label: "Damage or effect roll", kind: "dice", hint: "e.g. 2d6+3" },
      { key: "history", label: "History and hook", kind: "long", dm: true },
    ],
  },
  {
    key: "creature",
    label: "Creature",
    plural: "Creatures",
    badge: "C",
    scope: "world",
    statuses: ["active", "extinct", "legend"],
    summaryHint: "What it is in one line",
    fields: [
      { key: "statblock", label: "Stat block (compendium name)", kind: "text", hint: "e.g. Goblin Warrior" },
      { key: "habitat", label: "Where it lives", kind: "multi", options: ["arctic", "coast", "desert", "forest", "grassland", "hill", "mountain", "swamp", "underdark", "underwater", "urban"] },
      { key: "tactics", label: "Tactics", kind: "long", dm: true },
    ],
  },
  {
    key: "deity",
    label: "Deity",
    plural: "Deities",
    badge: "D",
    scope: "world",
    statuses: ["worshipped", "forgotten", "dead"],
    summaryHint: "God of what, in one line",
    fields: [
      { key: "domains", label: "Domains", kind: "text" },
      { key: "symbol", label: "Symbol", kind: "text" },
      { key: "truth", label: "The truth about them", kind: "long", dm: true },
    ],
  },
  {
    key: "lore",
    label: "Lore note",
    plural: "Lore notes",
    badge: "L",
    scope: "world",
    statuses: [],
    summaryHint: "What this note is about",
    fields: [],
  },
  {
    key: "thread",
    label: "Thread",
    plural: "Threads",
    badge: "T",
    scope: "campaign",
    statuses: ["open", "hot", "cooling", "resolved", "dropped"],
    summaryHint: "The open question, e.g. “Who burned the mill?”",
    fields: [
      { key: "stakes", label: "What happens if nobody acts", kind: "long", dm: true },
      { key: "last_session", label: "Last touched in session", kind: "number" },
      { key: "deadline", label: "Deadline (in-world date)", kind: "date", hint: "e.g. 1st of Thawmonth" },
    ],
  },
  {
    key: "secret",
    label: "Secret",
    plural: "Secrets",
    badge: "S",
    scope: "campaign",
    statuses: ["hidden", "hinted", "revealed"],
    summaryHint: "The secret in one sentence",
    fields: [
      { key: "importance", label: "Importance", kind: "select", options: ["1", "2", "3"], hint: "3 = campaign-shaping" },
      { key: "about", label: "About", kind: "link" },
      { key: "believe", label: "What players believe", kind: "text", dm: true },
      { key: "revealed_to", label: "Revealed to", kind: "text" },
      { key: "revealed_in", label: "Revealed in session", kind: "number" },
    ],
  },
  {
    key: "clue",
    label: "Clue",
    plural: "Clues",
    badge: "Cl",
    scope: "campaign",
    statuses: ["unfound", "found", "lost"],
    summaryHint: "What the players could find",
    fields: [
      { key: "secret", label: "Points to secret", kind: "link", linkTypes: ["secret"] },
      { key: "conclusion", label: "Leads to conclusion", kind: "link", linkTypes: ["conclusion"] },
      { key: "where", label: "Where it could be found", kind: "text", hint: "Leave empty to keep it floating" },
    ],
  },
  ...M3_TYPES,
  ...DUNGEON_TYPES,
  {
    key: "consequence",
    label: "Consequence",
    plural: "Consequences",
    badge: "Cq",
    scope: "campaign",
    statuses: ["pending", "due", "resolved", "dropped"],
    summaryHint: "What the party did, e.g. “They burned the granary”",
    fields: [
      { key: "caused_by", label: "Who caused it", kind: "link", linkTypes: ["pc", "npc", "faction"] },
      { key: "cause_session", label: "In session", kind: "number" },
      { key: "affects", label: "Who or what it affects", kind: "link" },
      { key: "trigger", label: "When it lands", kind: "select", options: ["next session", "session number", "party reaches a place", "in-world date", "condition"] },
      { key: "trigger_session", label: "Lands in session", kind: "number", hint: "For “session number”" },
      { key: "trigger_place", label: "Lands at place", kind: "link", linkTypes: ["location"] },
      { key: "trigger_when", label: "Date or condition", kind: "text", hint: "“Midwinter” or “if they return to Duskport”" },
      { key: "effect", label: "What happens", kind: "long", dm: true, hint: "The fallout, when it lands" },
    ],
  },
  {
    // Building blocks (features/blocks): reusable session pieces, shelved in Workshop → Blocks.
    key: "block",
    label: "Block",
    plural: "Blocks",
    badge: "Bk",
    scope: "world",
    statuses: ["ready", "draft", "used"],
    summaryHint: "The block in one line",
    fields: blockFields(),
  },
  {
    key: "inbox",
    label: "Idea",
    plural: "Inbox",
    badge: "+",
    scope: "world",
    statuses: [],
    summaryHint: "",
    fields: [],
  },
]);

export const TYPE_BY_KEY = new Map(TYPES.map((t) => [t.key, t]));

export function typeDef(key: string): TypeDef {
  return (
    TYPE_BY_KEY.get(key) ?? {
      key,
      label: key,
      plural: key,
      badge: key.slice(0, 1).toUpperCase(),
      scope: "world",
      statuses: [],
      fields: [],
      summaryHint: "",
    }
  );
}

/** Lore types shown in the library (not story or inbox types). */
export const LORE_TYPES = TYPES.filter((t) => t.scope === "world" && t.key !== "inbox" && t.key !== "block");
export const STORY_TYPES = TYPES.filter((t) => t.scope === "campaign");

/** Lore types sorted into groups for the type dropdown. A type left out lands in "Other". */
const LORE_GROUPS: { label: string; keys: string[] }[] = [
  { label: "People and powers", keys: ["npc", "faction", "deity", "church"] },
  { label: "Places", keys: ["location", "site", "room", "plane", "shop"] },
  { label: "Creatures and things", keys: ["creature", "item", "treasure_table"] },
  { label: "Adventure pieces", keys: ["puzzle", "trap", "random_table", "mood"] },
  { label: "Culture and cosmos", keys: ["culture", "language", "magic", "calendar", "setting"] },
  { label: "Notes and rules", keys: ["lore", "world_rule", "house_rule", "contradiction"] },
];

export function loreTypeGroups(types: TypeDef[] = LORE_TYPES): { label: string; types: TypeDef[] }[] {
  const by = new Map(types.map((t) => [t.key, t]));
  const used = new Set<string>();
  const groups = LORE_GROUPS.map((g) => ({
    label: g.label,
    types: g.keys.flatMap((k) => {
      const t = by.get(k);
      if (!t) return [];
      used.add(k);
      return [t];
    }),
  }));
  const rest = types.filter((t) => !used.has(t.key));
  if (rest.length) groups.push({ label: "Other", types: rest });
  return groups.filter((g) => g.types.length);
}

/** Split submitted template values into player-safe and DM-only buckets. */
export function splitFields(type: string, values: Record<string, string>) {
  const def = typeDef(type);
  const open: Record<string, string> = {};
  const dm: Record<string, string> = {};
  for (const f of def.fields) {
    const v = normalizeField(f, values[f.key] ?? "");
    if (!v) continue;
    (f.dm ? dm : open)[f.key] = v.slice(0, f.max ?? 4000);
  }
  return { open, dm };
}

/** Clean one submitted value for its field type. Invalid values become "" (not saved). */
export function normalizeField(f: Pick<FieldDef, "kind" | "options" | "other">, raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  switch (f.kind) {
    case "multi": {
      const picked = [...new Set(v.split(",").map((x) => x.trim()).filter(Boolean))];
      return (f.options ? picked.filter((x) => f.options!.includes(x)) : picked).join(", ");
    }
    case "check":
      return ["yes", "true", "on", "1"].includes(v.toLowerCase()) ? "yes" : "";
    case "number":
      return /^-?\d+(\.\d+)?$/.test(v) ? v : "";
    case "dice":
      return isFormula(v) ? v.replace(/\s+/g, "") : "";
    case "image":
      return /^https:\/\/[^\s"'<>]+$/i.test(v) ? v : "";
    case "clock": {
      const m = v.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
      if (!m) return "";
      const total = Math.min(12, Math.max(2, Number(m[2])));
      return `${Math.min(Number(m[1]), total)}/${total}`;
    }
    case "select":
      if (f.other) return v.slice(0, 60);
      return !f.options || f.options.includes(v) ? v : "";
    default:
      return v;
  }
}

/** A progress clock value "2/6" as numbers. */
export function parseClock(v: string): { filled: number; total: number } | null {
  const m = v.match(/^(\d+)\/(\d+)$/);
  return m ? { filled: Number(m[1]), total: Number(m[2]) } : null;
}

/**
 * Who sees a new entry. Player characters start visible to the party (usage test pick, Dec 10):
 * the party knows who is in it, and a player can hide their own page from the others. DM-only
 * notes stay in entity_secrets either way. Everything else starts DM-only.
 */
export function newVisibility(type: string): "dm" | "party" {
  return type === "pc" ? "party" : "dm";
}

import { LORE_TYPES } from "./registry";

/**
 * Lore's shelves: the + menu's groups, keeping only the kinds that are Lore entries, so
 * Lore and the + menu sort things one way (navigation audit, Dec 4, choice 6).
 * Story & secrets lives in Story, so its one Lore kind (contradictions) sits with Notes.
 */
export type Shelf = { key: string; label: string; types: string[] };

const LORE = new Set(LORE_TYPES.map((t) => t.key));

// The Wiki keeps its own shelves since the + menu was cut to 8 groups (first-time review, choice 9 A:
// "menu only, the Wiki stays the same"). Same lists the menu had on Dec 4.
const LAYOUT: { key: string; label: string; types: string[] }[] = [
  { key: "people", label: "People & cultures", types: ["npc", "pc", "creature", "culture", "language"] },
  { key: "places", label: "Places", types: ["location", "site", "room", "shop"] },
  { key: "table", label: "Session & table", types: ["session", "scene", "encounter", "puzzle", "trap", "journey", "downtime", "handout", "random_table", "mood", "renown"] },
  { key: "things", label: "Items & treasure", types: ["item", "loot", "treasure_table"] },
  { key: "groups", label: "Factions & orgs", types: ["faction", "church"] },
  { key: "cosmos", label: "Gods & cosmos", types: ["deity", "plane", "magic"] },
  { key: "rules", label: "World rules", types: ["setting", "world_rule", "house_rule", "calendar", "campaign_guide"] },
  { key: "notes", label: "Notes & ideas", types: ["lore", "thread", "secret", "clue", "rumor", "consequence", "foreshadow", "arc", "beat", "moment", "conclusion", "situation", "front", "clock", "event", "contradiction"] },
];

const placed = new Set(LAYOUT.flatMap((s) => s.types));

export const LORE_SHELVES: Shelf[] = LAYOUT.map((s) => ({
  ...s,
  // Any Lore type without a shelf sits with Notes, as before.
  types: [...s.types, ...(s.key === "notes" ? [...LORE].filter((t) => !placed.has(t)) : [])].filter((t) => LORE.has(t)),
})).filter((s) => s.types.length);

export const shelfFor = (type: string) => LORE_SHELVES.find((s) => s.types.includes(type));
export const shelfByKey = (key: string | undefined) => (key ? LORE_SHELVES.find((s) => s.key === key) : undefined);

import { ADD_GROUPS } from "@/features/create/catalog";
import { LORE_TYPES } from "./registry";

/**
 * Lore's shelves: the + menu's groups, keeping only the kinds that are Lore entries, so
 * Lore and the + menu sort things one way (navigation audit, Dec 4, choice 6).
 * Story & secrets lives in Story, so its one Lore kind (contradictions) sits with Notes.
 */
export type Shelf = { key: string; label: string; types: string[] };

const LORE = new Set(LORE_TYPES.map((t) => t.key));

const kinds = (key: string) => (ADD_GROUPS.find((g) => g.key === key)?.kinds ?? []).filter((k) => k.entity && LORE.has(k.key)).map((k) => k.key);

export const LORE_SHELVES: Shelf[] = ADD_GROUPS.filter((g) => g.key !== "story")
  .map((g) => ({ key: g.key, label: g.label, types: g.key === "notes" ? [...kinds("notes"), ...kinds("story")] : kinds(g.key) }))
  .filter((s) => s.types.length);

export const shelfFor = (type: string) => LORE_SHELVES.find((s) => s.types.includes(type));
export const shelfByKey = (key: string | undefined) => (key ? LORE_SHELVES.find((s) => s.key === key) : undefined);

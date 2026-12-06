// Player portal home helpers (Verdigris redesign). Pure, so they are unit-tested.
import type { WikiRow } from "@/lib/supabase/types-players";

const PEOPLE = new Set(["npc", "faction", "deity", "church"]);
const PLACES = new Set(["place", "location", "region", "site", "dungeon", "shop", "plane"]);

const seen = (r: Pick<WikiRow, "updated_at" | "revealed_at">) => r.revealed_at ?? r.updated_at ?? "";

/**
 * "Who and where": the party's current place (if the player may see it), then the people
 * and places the party learned about most recently.
 */
export function whoAndWhere(rows: WikiRow[], currentPlaceId: string | null, limit = { people: 4, places: 3 }) {
  const here = currentPlaceId ? rows.find((r) => r.id === currentPlaceId) ?? null : null;
  const recent = [...rows].sort((a, b) => seen(b).localeCompare(seen(a)));
  const people = recent.filter((r) => PEOPLE.has(r.type)).slice(0, limit.people);
  const places = recent.filter((r) => PLACES.has(r.type) && r.id !== here?.id).slice(0, limit.places);
  return { here, people, places };
}

/** My notes that match a search, newest first (title or body, case-insensitive). */
export function matchNotes<T extends { title: string; body: string }>(notes: T[], q: string, max = 5): T[] {
  const n = q.trim().toLowerCase();
  if (!n) return [];
  return notes.filter((x) => x.title.toLowerCase().includes(n) || x.body.toLowerCase().includes(n)).slice(0, max);
}

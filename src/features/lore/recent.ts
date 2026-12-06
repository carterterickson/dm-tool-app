// Favorites and recently viewed lore (T-01.06.06). Pure helpers; the browser keeps the lists per world.

export type Seen = { id: string; name: string; type: string };

export const RECENT_MAX = 10;
export const recentKey = (worldId: string) => `dmtool:recent:${worldId}`;
export const favKey = (worldId: string) => `dmtool:fav:${worldId}`;

/** Newest first, no duplicates, capped. */
export function pushRecent(list: Seen[], item: Seen, max = RECENT_MAX): Seen[] {
  return [item, ...list.filter((s) => s.id !== item.id)].slice(0, max);
}

/** Add if missing, remove if present. Favorites keep the order they were starred. */
export function toggleFav(list: Seen[], item: Seen): Seen[] {
  return list.some((s) => s.id === item.id) ? list.filter((s) => s.id !== item.id) : [...list, item];
}

/** Read a stored list, dropping anything malformed. */
export function readSeen(raw: string | null): Seen[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v)
      ? v.filter((s): s is Seen => s && typeof s.id === "string" && typeof s.name === "string" && typeof s.type === "string").slice(0, 50)
      : [];
  } catch {
    return [];
  }
}

/** Keep only entries that still exist, with their current names. */
export function liveOnly(list: Seen[], known: Map<string, { name: string; type: string }>): Seen[] {
  return list.flatMap((s) => {
    const k = known.get(s.id);
    return k ? [{ id: s.id, ...k }] : [];
  });
}

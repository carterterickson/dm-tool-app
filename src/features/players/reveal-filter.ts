export type RevealRow = { id: string; name: string; type: string; tier: string };

/** Pages players can see, narrowed by a search and a level ("" = all). */
export function filterReveal<T extends RevealRow>(rows: T[], q: string, tier: string): T[] {
  const needle = q.trim().toLowerCase();
  return rows.filter((r) => (!tier || r.tier === tier) && (!needle || r.name.toLowerCase().includes(needle) || r.type.toLowerCase().includes(needle)));
}

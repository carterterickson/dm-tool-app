import { derive, legacyStats, readSheet } from "@/features/players/sheet5e/derive";
import { STAT_KEYS, type Stats } from "./quick-stats";

/**
 * The party numbers from a player's sheet (card #534: Party stats reads the sheets, nothing typed).
 * A full 5e sheet is worked out fresh; an older short sheet gives what was typed in it. Null when the
 * sheet has none of the numbers.
 */
export function statsFromSheet(stats: Record<string, unknown> | null | undefined): Stats | null {
  if (!stats) return null;
  const flat: Record<string, unknown> = stats.dnd5e ? legacyStats(readSheet(stats.dnd5e), derive(readSheet(stats.dnd5e))) : stats;
  const out: Stats = {};
  for (const { key } of STAT_KEYS) {
    const v = flat[key];
    if (typeof v === "string" && v.trim()) out[key] = v.trim();
  }
  return Object.keys(out).length ? out : null;
}

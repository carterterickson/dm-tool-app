// Review #548: the treasure options a DM last used, per world, on this device. Shared by the
// Random tables page and the Run page's roller, with the trinket draw both use.
import { TREASURE_SOURCES, treasureTableFor } from "./builtins";
import { findTable, plainResult, rollOn, type RandomTable, type SessionPicks } from "./random";
import { cleanTreasureOptions, DEFAULT_TREASURE, type TreasureOptions } from "./treasure";

const key = (worldId: string) => `dmtool:treasure:${worldId}`;

export function readTreasureOptions(worldId: string): TreasureOptions {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(key(worldId));
    return raw ? cleanTreasureOptions(JSON.parse(raw)) : DEFAULT_TREASURE;
  } catch {
    return DEFAULT_TREASURE;
  }
}

export function writeTreasureOptions(worldId: string, o: TreasureOptions) {
  try {
    localStorage.setItem(key(worldId), JSON.stringify(o));
  } catch {
    /* a convenience only */
  }
}

/** An odd-and-end that fits where it's found, from the "Treasure: <source>" lists, no repeats. */
export function treasureTrinket(o: TreasureOptions, all: RandomTable[]) {
  const source = TREASURE_SOURCES.includes(o.source) ? o.source : "";
  const found = findTable(treasureTableFor(source), all) ?? findTable("Treasure", all);
  // Odds and ends never sneak in a kind the DM unticked: no coins, gems or magic lines then (Codex on #582).
  const table = found && { ...found, rows: trinketRows(found.rows, o) };
  return (p: SessionPicks) => {
    if (!table || !table.rows.trim()) return { text: "", picks: p };
    const r = rollOn(table, all, Math.random, undefined, p);
    return { text: plainResult(r.text), picks: r.picks };
  };
}

const KIND_WORDS: Partial<Record<keyof TreasureOptions["include"], RegExp>> = {
  coins: /\bcoins?\b|\b\d+d\d+\b[^()]*\b(?:cp|sp|ep|gp|pp)\b|^\s*[\d,]+\s*(?:cp|sp|ep|gp|pp)\b|\b(?:purse|strongbox)\b/i,
  gems: /\b(?:gems?|gemstones?|jewels?|pearls?|rub(?:y|ies)|emeralds?|sapphires?|diamonds?|amethysts?|opals?|garnets?)\b/i,
  magic: /\b(?:magic(?:al)?|potions?|scrolls?|wands?|enchanted|spells?|elixirs?|rings? of|cursed)\b/i,
};

/** The table's lines minus those that are mostly a kind the DM left out. Pure. */
export function trinketRows(rows: string, o: TreasureOptions): string {
  const out = Object.entries(KIND_WORDS).filter(([k]) => !o.include[k as keyof TreasureOptions["include"]]).map(([, re]) => re!);
  if (!out.length) return rows;
  return rows
    .split("\n")
    .filter((l) => !out.some((re) => re.test(l)))
    .join("\n");
}

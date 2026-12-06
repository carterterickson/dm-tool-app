// Currency, shop prices, treasure tables and the loot log (F-02.09). Pure, so it is unit-tested.

import { roll, type Rng } from "@/lib/dice";

export type Coin = { abbr: string; worth: number };

/** 5e coins, worth in copper. Electrum is left out of change-making on purpose. */
export const DEFAULT_CURRENCY: Coin[] = [
  { abbr: "cp", worth: 1 },
  { abbr: "sp", worth: 10 },
  { abbr: "gp", worth: 100 },
  { abbr: "pp", worth: 1000 },
];

/**
 * Reads currency lines. Two forms:
 *   "gp = 100"        worth in the smallest coin
 *   "1 gp = 10 sp"    relative to a coin already known
 * Falls back to 5e coins when nothing parses.
 */
export function parseCurrency(text: string | undefined): Coin[] {
  if (!text?.trim()) return DEFAULT_CURRENCY;
  const coins = new Map<string, number>();
  const pending: [string, number, string][] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const m = raw.trim().toLowerCase().match(/^(?:1\s+)?([a-z][\w ]{0,20}?)\s*=\s*([\d.]+)\s*([a-z][\w ]{0,20})?$/);
    if (!m) continue;
    const abbr = m[1].trim();
    const value = Number(m[2]);
    const unit = m[3]?.trim();
    if (!(value > 0)) continue;
    if (unit && unit !== abbr) pending.push([abbr, value, unit]);
    else coins.set(abbr, value);
  }
  if (coins.size === 0 && pending.length) {
    const abbrs = new Set(pending.map((p) => p[0]));
    const base = pending.find((p) => !abbrs.has(p[2]))?.[2] ?? pending[0][2];
    coins.set(base, 1);
  }
  for (let pass = 0; pass < 6 && pending.length; pass++) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const [abbr, value, unit] = pending[i];
      const base = coins.get(unit);
      if (base !== undefined) {
        coins.set(abbr, value * base);
        pending.splice(i, 1);
      }
    }
  }
  if (coins.size === 0) return DEFAULT_CURRENCY;
  return [...coins].map(([abbr, worth]) => ({ abbr, worth })).sort((a, b) => a.worth - b.worth);
}

/** "2 gp 5 sp" or "15gp" or "1,200 gp" → value in the smallest coin. null if no coin found. */
export function parsePrice(text: string | undefined, coins: Coin[] = DEFAULT_CURRENCY): number | null {
  if (!text) return null;
  const byAbbr = new Map(coins.map((c) => [c.abbr, c.worth]));
  let total = 0;
  let found = false;
  const re = /([\d][\d,]*(?:\.\d+)?)\s*([a-z][a-z ]{0,20}?)(?=$|[^a-z])/gi;
  for (const m of text.matchAll(re)) {
    const worth = byAbbr.get(m[2].trim().toLowerCase());
    if (worth === undefined) continue;
    total += Number(m[1].replace(/,/g, "")) * worth;
    found = true;
  }
  return found ? Math.round(total) : null;
}

/** The coin prices are counted in: gp when the world has it, else the largest coin. */
export function mainCoin(coins: Coin[]): string {
  return coins.some((c) => c.abbr === "gp") ? "gp" : ([...coins].sort((a, b) => b.worth - a.worth)[0]?.abbr ?? "");
}

/**
 * Value in the smallest coin → "1 gp 5 sp", using at most two coins and nothing bigger
 * than `top` (default: gp when it exists), so 5,500 cp reads "55 gp", not "11 crown".
 */
export function formatPrice(value: number, coins: Coin[] = DEFAULT_CURRENCY, top = mainCoin(coins)): string {
  if (!Number.isFinite(value)) return "";
  const cap = coins.find((c) => c.abbr === top)?.worth ?? Infinity;
  const sorted = [...coins].filter((c) => c.worth <= cap).sort((a, b) => b.worth - a.worth);
  if (value <= 0) return `0 ${sorted.at(-1)?.abbr ?? ""}`.trim();
  const parts: string[] = [];
  let left = Math.round(value);
  for (const c of sorted) {
    if (parts.length === 2) break;
    const n = Math.floor(left / c.worth);
    if (n > 0) {
      parts.push(`${n.toLocaleString("en-US")} ${c.abbr}`);
      left -= n * c.worth;
    }
  }
  return parts.join(" ");
}

export function convert(value: number, to: string, coins: Coin[] = DEFAULT_CURRENCY): number | null {
  const c = coins.find((x) => x.abbr === to);
  return c ? value / c.worth : null;
}

export type StockLine = { item: string; price: number | null; priceText: string; stock: number | null; raw: string };

/** Inventory lines "item | price | stock" (T-02.09.02). Price and stock are optional. */
export function parseInventory(text: string | undefined, coins: Coin[] = DEFAULT_CURRENCY): StockLine[] {
  if (!text) return [];
  return text
    .split("\n")
    .map((l) => l.replace(/^[-*•\s]+/, "").trim())
    .filter(Boolean)
    .map((raw) => {
      const [item, priceText = "", stockText = ""] = raw.split("|").map((s) => s.trim());
      const stockNum = stockText === "" ? null : Number(stockText.replace(/[^\d.]/g, ""));
      return { item, priceText, price: parsePrice(priceText, coins), stock: stockNum !== null && Number.isFinite(stockNum) ? stockNum : null, raw };
    });
}

/** Applies a shop's price modifier (percent). Empty or bad modifier = list price. */
export function adjustedPrice(price: number, markup: string | number | undefined): number {
  const pct = Number(markup);
  if (!markup || !Number.isFinite(pct) || pct <= 0) return price;
  return Math.max(1, Math.round((price * pct) / 100));
}

export type TableRow = { min: number; max: number; result: string };

/** Treasure table rows "01-30 | result" or plain results (one slot each) (T-02.09.03). */
export function parseTable(text: string | undefined): TableRow[] {
  if (!text) return [];
  const lines = text
    .split("\n")
    .map((l) => l.replace(/^[-*•\s]+/, "").trim())
    .filter(Boolean);
  const rows: TableRow[] = [];
  let next = 1;
  for (const line of lines) {
    const m = line.match(/^(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?\s*[|:.)]\s*(.+)$/);
    if (m) {
      const fix = (s: string) => (s === "00" ? 100 : Number(s));
      const min = fix(m[1]);
      const max = m[2] ? fix(m[2]) : min;
      rows.push({ min: Math.min(min, max), max: Math.max(min, max), result: m[3].trim() });
      next = Math.max(min, max) + 1;
    } else {
      rows.push({ min: next, max: next, result: line });
      next++;
    }
  }
  return rows;
}

/** The die to roll: the table's own die, or 1dN where N = highest row. */
export function tableDie(rows: TableRow[], die: string | undefined): string {
  const d = (die ?? "").trim().toLowerCase();
  if (d) return /^\d/.test(d) ? d : `1${d}`;
  const top = Math.max(0, ...rows.map((r) => r.max));
  return `1d${top || 1}`;
}

/** Rolls dice inside a result ("2d6 × 10 gp" → "70 gp"). Unknown text stays as is. */
export function rollInline(text: string, rng: Rng): string {
  return text.replace(/(\d*d\d+(?:\s*[+-]\s*\d+)?)(?:\s*[×x*]\s*([\d,]+))?/gi, (whole, formula: string, mult?: string) => {
    try {
      const r = roll(formula.replace(/\s+/g, ""), rng).total;
      const total = mult ? r * Number(mult.replace(/,/g, "")) : r;
      return total.toLocaleString("en-US");
    } catch {
      return whole;
    }
  });
}

export type TableRoll = { die: string; total: number; row: TableRow | null; result: string };

export function rollTable(rows: TableRow[], die: string | undefined, rng: Rng): TableRoll {
  const d = tableDie(rows, die);
  let total: number;
  try {
    total = roll(d, rng).total;
  } catch {
    total = 1 + Math.floor(rng() * Math.max(1, rows.length));
  }
  const row = rows.find((r) => total >= r.min && total <= r.max) ?? null;
  return { die: d, total, row, result: row ? rollInline(row.result, rng) : "Nothing (no row covers this roll)" };
}

export type LootRow = { id: string; name: string; status: string; fields: Record<string, string> };

/** Party treasury from the loot log (T-02.09.04). Only "held" loot counts. */
export function treasury(loot: LootRow[], coins: Coin[] = DEFAULT_CURRENCY) {
  const byHolder = new Map<string, number>();
  let party = 0;
  let total = 0;
  for (const l of loot) {
    if (l.status && l.status !== "held") continue;
    const v = parsePrice(l.fields.value, coins) ?? 0;
    total += v;
    if (l.fields.who && v > 0) byHolder.set(l.fields.who, (byHolder.get(l.fields.who) ?? 0) + v);
    else party += v;
  }
  return { party, total, byHolder };
}

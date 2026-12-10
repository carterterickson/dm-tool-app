// Random tables (F-12.05): weighted or ranged entries, nested {{table:Name}} references,
// inline amounts like "1d4 smugglers", and tables scoped to a region or culture.
// Review #511 (Dec 10): no dice decide the pick. An entry is drawn at random from the list, and
// within one game session the same entry, or a near copy of a result, doesn't come up again
// until the list runs out.

import type { Rng } from "@/lib/dice";
import { parseTable, rollInline } from "@/features/worldbuilding/economy";

export type RandomTable = {
  id: string;
  name: string;
  rows: string;
  die?: string;
  /** Region or culture id. Empty = the whole world. */
  where?: string;
  builtIn?: boolean;
  /** Helper tables are used by others and hidden from the main list. */
  helper?: boolean;
};

export type Entry = { weight: number; min: number; max: number; result: string };
export type Parsed = { mode: "weighted" | "ranged"; entries: Entry[] };

const RANGE = /^(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?\s*[|:.)]\s*(.+)$/;
const WEIGHT = /^(\d{1,3})\s*[x×]\s+(.+)$/i;

function lines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.replace(/^[-*•\s]+/, "").trim())
    .filter(Boolean);
}

/** Reads a table's entries. Any "1-4 | …" line switches the table to ranged mode. */
export function parseEntries(text: string | undefined): Parsed {
  const ls = lines(text ?? "");
  if (ls.some((l) => RANGE.test(l))) {
    return { mode: "ranged", entries: parseTable(text).map((r) => ({ ...r, weight: r.max - r.min + 1 })) };
  }
  let next = 1;
  const entries = ls.map((l) => {
    const m = l.match(WEIGHT);
    const weight = m ? Math.max(1, Number(m[1])) : 1;
    const e = { weight, min: next, max: next + weight - 1, result: (m ? m[2] : l).trim() };
    next += weight;
    return e;
  });
  return { mode: "weighted", entries };
}

/** Odds of each entry, as a whole percent. */
export function odds(p: Parsed): number[] {
  const total = p.entries.reduce((s, e) => s + e.weight, 0) || 1;
  return p.entries.map((e) => Math.round((e.weight / total) * 100));
}

/** Turns a pasted list into table text: strips bullets and "1." numbering and drops blanks. Repeats become weights ("2x …"). */
export function fromPaste(text: string): string {
  const count = new Map<string, { text: string; n: number }>();
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.replace(/^\s*(?:[-*•]|\(?\d{1,3}[.)](?=\s))\s*/, "").trim();
    if (!l) continue;
    const k = l.toLowerCase();
    const hit = count.get(k);
    if (hit) hit.n++;
    else count.set(k, { text: l, n: 1 });
  }
  return [...count.values()].map((c) => (c.n > 1 ? `${c.n}x ${c.text}` : c.text)).join("\n");
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Finds a table by name. A table scoped to the current region or culture wins,
 * then the world's own tables, then the built-ins.
 */
export function findTable(name: string, tables: RandomTable[], scope?: string): RandomTable | undefined {
  const n = norm(name);
  const named = tables.filter((t) => norm(t.name) === n);
  return (
    (scope ? named.find((t) => t.where === scope) : undefined) ??
    named.find((t) => !t.builtIn && !t.where) ??
    named.find((t) => t.builtIn) ??
    named[0]
  );
}

/** Tables that show for a scope: unscoped ones plus the scope's own. Scoped names hide same-named world tables. */
export function tablesFor(tables: RandomTable[], scope?: string): RandomTable[] {
  const visible = tables.filter((t) => !t.helper && (!t.where || t.where === scope));
  return visible.filter((t) => findTable(t.name, visible, scope) === t);
}

export type Step = { table: string; result: string; depth: number };
export type RollOutcome = { table: string; text: string; steps: Step[] };

/**
 * What's been drawn this game session: the entries used per table (by name) and the results.
 * Passed to `rollOn`, which returns the updated copy; omit it to draw with repeats.
 */
export type SessionPicks = { used: Record<string, string[]>; results: string[] };
export const NO_PICKS: SessionPicks = { used: {}, results: [] };

const NEST = /\{\{\s*(?:table\s*:\s*)?([^{}]{1,80}?)\s*\}\}/gi;
const MAX_DEPTH = 6;
const TRIES = 12;

/** Draws one entry by weight from the ones not used yet; when all are used the list starts over. */
function drawEntry(p: Parsed, used: string[], rng: Rng): { entry: Entry | null; reset: boolean } {
  if (!p.entries.length) return { entry: null, reset: false };
  let pool = p.entries.filter((e) => !used.includes(e.result));
  const reset = pool.length === 0;
  if (reset) {
    // Start over, but not with the last one, unless every row reads the same.
    const others = p.entries.filter((e) => e.result !== used.at(-1));
    pool = others.length ? others : p.entries;
  }
  const total = pool.reduce((s, e) => s + e.weight, 0);
  let r = rng() * total;
  for (const e of pool) {
    r -= e.weight;
    if (r < 0) return { entry: e, reset };
  }
  return { entry: pool.at(-1) ?? null, reset };
}

const STOP = new Set(["the", "a", "an", "of", "and", "or", "to", "in", "on", "at", "with", "for", "is", "it", "its", "from", "by"]);
const words = (s: string) =>
  new Set(
    plainResult(s)
      .toLowerCase()
      .replace(/[^a-z0-9' ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)),
  );

/**
 * A near copy: the same words (ignoring numbers, "the", "of"…), one result inside another
 * ("Adra Barrow" and "Adra Barrow of the Fens"), or mostly the same longer sentence.
 */
export function nearSame(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return plainResult(a).trim().toLowerCase() === plainResult(b).trim().toLowerCase();
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  const shared = [...small].filter((w) => big.has(w)).length;
  if (shared === small.size && (small.size >= 2 || small.size === big.size)) return true;
  return small.size >= 4 && shared / (x.size + y.size - shared) >= 0.6;
}

/** Draws on a table, following nested references and filling inline amounts. */
export function rollOn(table: RandomTable, tables: RandomTable[], rng: Rng, scope?: string, picks?: SessionPicks): RollOutcome & { picks: SessionPicks } {
  // `strict`: pattern-only tables also skip the patterns already drawn (used after a few near copies).
  const attempt = (strict: boolean): { out: RollOutcome; used: Record<string, string[]> } => {
    // Own keys only, so a table named "constructor" or "toString" works (Codex on #537).
    const used: Record<string, string[]> = Object.create(null);
    for (const [k, v] of Object.entries(picks?.used ?? {})) if (Array.isArray(v)) used[k] = [...v];
    const steps: Step[] = [];
    const run = (t: RandomTable, depth: number, path: string[]): string => {
      const key = norm(t.name);
      const parsed = parseEntries(t.rows);
      // A table made only of patterns ("{{table:First names}} {{table:Family names}}") reuses them:
      // the lists inside give the variety and don't repeat.
      const builder = parsed.entries.every((e) => new RegExp(NEST.source, "i").test(e.result));
      const { entry, reset } = drawEntry(parsed, picks && (!builder || strict) ? (used[key] ?? []) : [], rng);
      if (picks && entry) used[key] = reset ? [entry.result] : [...(used[key] ?? []), entry.result];
      const raw = entry ? entry.result : "(this table is empty)";
      const step: Step = { table: t.name, result: raw, depth };
      steps.push(step);
      const nested = raw.replace(NEST, (whole, name: string) => {
        const inner = findTable(name, tables, scope);
        if (!inner) return `[no table “${name.trim()}”]`;
        if (path.includes(norm(inner.name)) || depth >= MAX_DEPTH) return `[loop: ${inner.name}]`;
        return run(inner, depth + 1, [...path, norm(inner.name)]);
      });
      const text = rollInline(nested, rng);
      step.result = text;
      return text;
    };
    return { out: { table: table.name, text: run(table, 0, [norm(table.name)]), steps }, used: { ...used } };
  };
  let best = attempt(false);
  if (picks) {
    // A fresh entry can still read like an earlier result (a two-part name, a reworded rumor): draw
    // again. After a few tries, pattern tables stop reusing patterns too (Codex on #537).
    for (let i = 1; i < TRIES && picks.results.some((r) => nearSame(r, best.out.text)); i++) best = attempt(i >= 3);
  }
  const next: SessionPicks = picks ? { used: best.used, results: [...picks.results, best.out.text].slice(-500) } : NO_PICKS;
  return { ...best.out, picks: next };
}

/**
 * How many different results a table can give: its entries, with each "{{table:…}}" pattern
 * counted as every mix of the lists inside it. "Names" is thousands, not "2 entries".
 */
export function resultCount(table: RandomTable, tables: RandomTable[], scope?: string, depth = 0): number {
  const entries = [...new Set(parseEntries(table.rows).entries.map((e) => e.result))];
  if (depth > MAX_DEPTH) return entries.length;
  return entries.reduce((sum, e) => {
    let n = 1;
    for (const m of e.matchAll(new RegExp(NEST.source, "gi"))) {
      const inner = findTable(m[1], tables, scope);
      if (inner && norm(inner.name) !== norm(table.name)) n *= Math.max(1, resultCount(inner, tables, scope, depth + 1));
    }
    return sum + n;
  }, 0);
}

/** Plain text of a result: @-mentions become names. */
export function plainResult(text: string): string {
  return text.replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1");
}

export type HistoryItem = { id: string; table: string; text: string; at: number };

export function pushHistory(list: HistoryItem[], item: HistoryItem, max = 25): HistoryItem[] {
  return [item, ...list].slice(0, max);
}

/** A sensible entity name for a saved result: the first clause, short. */
export function nameFromResult(text: string): string {
  const plain = plainResult(text).trim();
  const first = plain.split(/(?<=[.!?])\s|[,;:]\s| — | - /)[0] ?? plain;
  return (first.length > 80 ? first.slice(0, 77).trimEnd() + "…" : first).replace(/[.!?]$/, "");
}

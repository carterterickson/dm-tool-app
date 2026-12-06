// Random tables (F-12.05): weighted or ranged entries, nested {{table:Name}} references,
// inline dice, and tables scoped to a region or culture.

import { roll, type Rng } from "@/lib/dice";
import { parseTable, rollInline, tableDie } from "@/features/worldbuilding/economy";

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

export type Step = { table: string; die: string; total: number; result: string; depth: number };
export type RollOutcome = { table: string; text: string; steps: Step[] };

const NEST = /\{\{\s*(?:table\s*:\s*)?([^{}]{1,80}?)\s*\}\}/gi;
const MAX_DEPTH = 6;

function pickEntry(p: Parsed, die: string | undefined, rng: Rng): { die: string; total: number; entry: Entry | null } {
  if (!p.entries.length) return { die: "", total: 0, entry: null };
  if (p.mode === "ranged") {
    const d = tableDie(p.entries, die);
    let total: number;
    try {
      total = roll(d, rng).total;
    } catch {
      total = 1 + Math.floor(rng() * p.entries.at(-1)!.max);
    }
    return { die: d, total, entry: p.entries.find((e) => total >= e.min && total <= e.max) ?? null };
  }
  const top = p.entries.at(-1)!.max;
  const total = 1 + Math.floor(rng() * top);
  return { die: `1d${top}`, total, entry: p.entries.find((e) => total >= e.min && total <= e.max) ?? null };
}

/** Rolls on a table, following nested references and rolling inline dice. */
export function rollOn(table: RandomTable, tables: RandomTable[], rng: Rng, scope?: string): RollOutcome {
  const steps: Step[] = [];
  const run = (t: RandomTable, depth: number, path: string[]): string => {
    const { die, total, entry } = pickEntry(parseEntries(t.rows), t.die, rng);
    const raw = entry ? entry.result : "(no entry for this roll)";
    const step: Step = { table: t.name, die, total, result: raw, depth };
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
  return { table: table.name, text: run(table, 0, [norm(table.name)]), steps };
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

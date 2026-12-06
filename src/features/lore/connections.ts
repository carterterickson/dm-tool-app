// How two related entries connect (Carter, Dec 3 review #105): a fixed list so labels stay
// consistent across the wiki and library, plus any the DM added before. Pure.

import { kindOf, reverseLabel, type Kind } from "./relations";

export type Connection = { label: string; reverse: string; kind: Kind };

/** The standard list, read as "A <label> B". */
export const CONNECTIONS: Connection[] = [
  { label: "is part of", reverse: "contains", kind: "other" },
  { label: "contains", reverse: "is part of", kind: "other" },
  { label: "sits beneath", reverse: "sits above", kind: "other" },
  { label: "is near", reverse: "is near", kind: "other" },
  { label: "is named after", reverse: "gave its name to", kind: "other" },
  { label: "is the old name of", reverse: "was once called", kind: "other" },
  { label: "is the ruins of", reverse: "now lies in ruins as", kind: "other" },
  { label: "is home to", reverse: "lives in", kind: "other" },
  { label: "is the seat of", reverse: "has its seat in", kind: "allegiance" },
  { label: "is ruled by", reverse: "rules", kind: "allegiance" },
  { label: "was founded by", reverse: "founded", kind: "other" },
  { label: "is a branch of", reverse: "has a branch in", kind: "membership" },
  { label: "belongs to", reverse: "owns", kind: "other" },
  { label: "is allied with", reverse: "is allied with", kind: "allegiance" },
  { label: "is a rival of", reverse: "is a rival of", kind: "rivalry" },
];

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** The connection for a label: the standard one when it matches, otherwise a custom one. */
export function connectionFor(label: string): Connection {
  const l = label.trim().replace(/\s+/g, " ");
  const known = CONNECTIONS.find((c) => norm(c.label) === norm(l));
  if (known) return known;
  return { label: l, reverse: reverseLabel(l), kind: kindOf(l) };
}

/** Labels already used in the world that aren't on the standard list, A to Z, without repeats. */
export function customLabels(used: string[]): string[] {
  const std = new Set(CONNECTIONS.flatMap((c) => [norm(c.label), norm(c.reverse)]));
  const out = new Map<string, string>();
  for (const raw of used) {
    const l = raw.trim().replace(/\s+/g, " ");
    if (l && !std.has(norm(l)) && !out.has(norm(l))) out.set(norm(l), l);
  }
  return [...out.values()].sort((a, b) => a.localeCompare(b)).slice(0, 40);
}

// Name generator (T-02.03.02). Learns letter patterns from a culture's sample names
// (order-2 Markov chain) so new names sound like they belong. Pure and seedable.

import type { Rng } from "@/lib/dice";

/** Split a comma, semicolon or line separated list into clean, unique names. */
export function parseList(text: string | undefined): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const name = raw.replace(/^[-*•\s]+/, "").trim();
    if (!name || name.length > 40) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

const START = "^^";
const END = "$";

export type NameModel = {
  order: number;
  next: Map<string, string[]>;
  /** Order-1 table, used now and then so small sample sets still produce new names. */
  loose: Map<string, string[]>;
  samples: Set<string>;
  minLen: number;
  maxLen: number;
};

function table(samples: string[], order: number) {
  const next = new Map<string, string[]>();
  for (const s of samples) {
    const padded = START.slice(0, order) + s + END;
    for (let i = 0; i + order < padded.length; i++) {
      const key = padded.slice(i, i + order);
      const list = next.get(key) ?? [];
      list.push(padded[i + order]);
      next.set(key, list);
    }
  }
  return next;
}

export function buildModel(samples: string[], order = 2): NameModel {
  const clean = samples.map((s) => s.toLowerCase()).filter((s) => s.length >= 2);
  const lens = clean.map((s) => s.length);
  return {
    order,
    next: table(clean, order),
    loose: table(clean, 1),
    samples: new Set(clean),
    minLen: Math.max(2, Math.min(...lens, 12) - 1),
    maxLen: Math.max(4, Math.max(...lens, 3) + 2),
  };
}

const cap = (s: string) => s.replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

/** One new name, or null if the model can't make a fresh one. Avoids copying a sample. */
export function generate(model: NameModel, rng: Rng, tries = 40): string | null {
  if (model.next.size === 0) return null;
  for (let t = 0; t < tries; t++) {
    let key = START.slice(0, model.order);
    let out = "";
    while (out.length <= model.maxLen) {
      const strict = model.next.get(key);
      const loose = key.at(-1) === "^" ? undefined : model.loose.get(key.slice(-1));
      const options = loose && (rng() < 0.3 || !strict) ? loose : strict;
      if (!options) break;
      const ch = options[Math.floor(rng() * options.length)];
      if (ch === END) break;
      out += ch;
      key = (key + ch).slice(-model.order);
    }
    if (out.length < Math.max(3, model.minLen) || out.length > model.maxLen) continue;
    if (/(.)\1\1/.test(out) || !/[aeiouy]/.test(out)) continue;
    if (model.samples.has(out)) continue;
    return cap(out);
  }
  return null;
}

/** Syllable fallback when a culture has fewer than 3 samples. */
const ONSETS = ["b", "d", "k", "l", "m", "n", "r", "s", "t", "v", "th", "br", "kr", "dr", "sh"];
const VOWELS = ["a", "e", "i", "o", "u", "ae", "ia", "ou"];
const CODAS = ["", "", "n", "r", "s", "l", "th", "k"];

export function syllableName(rng: Rng, syllables = 2 + Math.floor(rng() * 2)): string {
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  let s = "";
  for (let i = 0; i < syllables; i++) s += pick(ONSETS) + pick(VOWELS) + (i === syllables - 1 ? pick(CODAS) : "");
  return cap(s);
}

export type CultureNames = { given: string[]; family: string[]; place: string[] };

export function cultureNames(fields: Record<string, string>): CultureNames {
  return { given: parseList(fields.given_names), family: parseList(fields.family_names), place: parseList(fields.place_names) };
}

/** n unique names of a kind ("person" = given + family when family samples exist). */
export function generateNames(names: CultureNames, kind: "person" | "place", n: number, rng: Rng): string[] {
  const given = names.given.length >= 3 ? buildModel(names.given) : null;
  const family = names.family.length >= 3 ? buildModel(names.family) : null;
  const place = names.place.length >= 3 ? buildModel(names.place) : null;
  const one = (m: NameModel | null) => (m && generate(m, rng)) || syllableName(rng);
  const out = new Set<string>();
  for (let i = 0; out.size < n && i < n * 10; i++) {
    if (kind === "place") out.add(one(place));
    else out.add(family || names.family.length ? `${one(given)} ${family ? one(family) : names.family[Math.floor(rng() * names.family.length)]}` : one(given));
  }
  return [...out];
}

/** "word = meaning" lines (glossary and phrases, T-02.03.03). */
export function parsePairs(text: string | undefined): { term: string; meaning: string }[] {
  if (!text) return [];
  return text
    .split("\n")
    .map((l) => l.replace(/^[-*•\s]+/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.+?)\s*(?:=|—|–|:)\s*(.+)$/);
      return m ? { term: m[1].trim(), meaning: m[2].trim() } : { term: l, meaning: "" };
    });
}

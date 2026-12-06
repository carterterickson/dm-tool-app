// Duplicates and merging (F-01.09). Pure, so it is unit-tested.

export type DupEntry = { id: string; name: string; type: string; aliases: string[]; summary?: string };
export type DupPair = { a: DupEntry; b: DupEntry; score: number; why: string };

/** Lowercase, no accents, no punctuation, no leading article. */
export function normalize(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(the|a|an) /, "");
}

function lev(a: string, b: string) {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

/** 0–1, 1 = same text. */
export function similarity(a: string, b: string) {
  if (!a.length && !b.length) return 1;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
}

/**
 * Likely duplicates: same normalized name or alias, a near-identical spelling, or one name being the
 * other plus a title ("Ysolde" / "Ysolde Varn"). Different types only match on an exact name.
 */
export function findDuplicates(entries: DupEntry[], threshold = 0.84): DupPair[] {
  const keys = entries.map((e) => ({ e, names: [...new Set([e.name, ...e.aliases].map(normalize).filter(Boolean))] }));
  const out: DupPair[] = [];
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++) {
      const A = keys[i];
      const B = keys[j];
      let best = { score: 0, why: "" };
      for (const x of A.names)
        for (const y of B.names) {
          if (x === y) best = { score: 1, why: x === normalize(A.e.name) && y === normalize(B.e.name) ? "Same name" : "Name matches an alias" };
          else if (A.e.type === B.e.type) {
            const s = Math.abs(x.length - y.length) > (1 - threshold) * Math.max(x.length, y.length) ? 0 : similarity(x, y);
            if (s > best.score && s >= threshold) best = { score: s, why: "Similar spelling" };
            const [short, long] = x.length < y.length ? [x, y] : [y, x];
            if (short.length >= 4 && (long.startsWith(`${short} `) || long.endsWith(` ${short}`)) && best.score < 0.9) best = { score: 0.9, why: "One name contains the other" };
          }
        }
      if (best.score && (A.e.type === B.e.type || best.score === 1)) out.push({ a: A.e, b: B.e, ...best });
    }
  return out.sort((p, q) => q.score - p.score || p.a.name.localeCompare(q.a.name));
}

/** One key per pair, whichever side comes first. */
export function pairKey(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Drop pairs the DM marked "not duplicates" or already linked with a relationship. */
export function withoutSettled<P extends { a: { id: string }; b: { id: string } }>(pairs: P[], settled: Set<string>) {
  return pairs.filter((p) => !settled.has(pairKey(p.a.id, p.b.id)));
}

/** Swap every @-mention and link value pointing at `from` so it points at `to`. */
export function replaceId(text: string, from: string, to: string) {
  return text.split(`](${from})`).join(`](${to})`);
}
export function replaceInFields(fields: Record<string, string>, from: string, to: string) {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v === from ? to : replaceId(v, from, to)]));
}

export type MergeSide = {
  id: string;
  name: string;
  summary: string;
  status: string;
  aliases: string[];
  tags: string[];
  md: string;
  dmMd: string;
  fields: Record<string, string>;
  dmFields: Record<string, string>;
};
export type Pick = "a" | "b";
export type MergeChoices = { name: Pick; summary: Pick; status: Pick; md: Pick | "both"; dmMd: Pick | "both"; fields: Record<string, Pick> };

/** The keeper (a) after taking the chosen parts of b. b's name becomes an alias; tags and aliases join. */
export function mergeSides(a: MergeSide, b: MergeSide, c: MergeChoices, today: string) {
  const pick = <K extends keyof MergeSide>(k: K, p: Pick) => (p === "a" ? a[k] : b[k]);
  const join = (x: string, y: string, p: Pick | "both") => {
    if (p !== "both") return p === "a" ? x : y;
    if (!y.trim() || x.trim() === y.trim()) return x;
    if (!x.trim()) return y;
    return `${x.trimEnd()}\n\n---\n*Merged from ${b.name} (${today}):*\n\n${y.trim()}`;
  };
  const name = pick("name", c.name) as string;
  const keys = new Set([...Object.keys(a.fields), ...Object.keys(b.fields)]);
  const dmKeys = new Set([...Object.keys(a.dmFields), ...Object.keys(b.dmFields)]);
  const take = (k: string, x: Record<string, string>, y: Record<string, string>) => {
    const p = c.fields[k] ?? (x[k] ? "a" : "b");
    return (p === "a" ? x[k] : y[k]) || x[k] || y[k] || "";
  };
  const fields = Object.fromEntries([...keys].map((k) => [k, take(k, a.fields, b.fields)]).filter(([, v]) => v));
  const dmFields = Object.fromEntries([...dmKeys].map((k) => [k, take(k, a.dmFields, b.dmFields)]).filter(([, v]) => v));
  const fix = (t: string) => replaceId(t, b.id, a.id);
  return {
    name,
    summary: pick("summary", c.summary) as string,
    status: pick("status", c.status) as string,
    aliases: [...new Set([...a.aliases, ...b.aliases, a.name, b.name])].filter((x) => x && normalize(x) !== normalize(name)),
    tags: [...new Set([...a.tags, ...b.tags])],
    md: fix(join(a.md, b.md, c.md)),
    dmMd: fix(join(a.dmMd, b.dmMd, c.dmMd)),
    fields: replaceInFields(fields, b.id, a.id),
    dmFields: replaceInFields(dmFields, b.id, a.id),
  };
}

// Instant client search over a world's entity index (T-01.07.01, ADR 0006).
// Plain scoring instead of a library: names, aliases, tags and summaries of a few
// thousand entities score in well under 100 ms, with prefix and typo-tolerant matching.

export type SearchEntry = {
  id: string;
  name: string;
  type: string;
  aliases: string[];
  tags: string[];
  summary: string;
  status: string;
  campaign_id: string | null;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Edit distance with an early exit; only used for short words. */
function within1(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      // allow a swap of two neighbours ("goblni")
      if (a[i + 1] === b[j] && a[i] === b[j + 1]) {
        i += 2;
        j += 2;
        continue;
      }
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function scoreText(text: string, q: string, words: string[]): number {
  const t = norm(text);
  if (!t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  const tw = t.split(" ");
  // every query word must match some word by prefix (or by one typo for 4+ letters)
  let total = 0;
  for (const w of words) {
    let best = 0;
    for (const x of tw) {
      if (x === w) best = Math.max(best, 20);
      else if (x.startsWith(w)) best = Math.max(best, 15);
      else if (w.length >= 4 && within1(x.slice(0, w.length), w)) best = Math.max(best, 8);
      else if (w.length >= 4 && within1(x, w)) best = Math.max(best, 8);
    }
    if (!best) return t.includes(q) ? 10 : 0;
    total += best;
  }
  return 30 + total;
}

export function matchEntities<T extends SearchEntry>(index: T[], query: string, limit = 20, boost?: Set<string>): T[] {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(" ");
  const scored: { e: T; s: number }[] = [];
  for (const e of index) {
    let s = scoreText(e.name, q, words) * 2;
    for (const a of e.aliases) s = Math.max(s, scoreText(a, q, words) * 1.8);
    for (const t of e.tags) if (norm(t) === q || norm(t).startsWith(q)) s = Math.max(s, 50);
    if (!s && e.summary) s = scoreText(e.summary, q, words) * 0.6;
    if (s > 0) {
      if (boost?.has(e.id)) s += 100;
      scored.push({ e, s });
    }
  }
  scored.sort((a, b) => b.s - a.s || a.e.name.localeCompare(b.e.name));
  return scored.slice(0, limit).map((x) => x.e);
}

// Retrieval for "Ask your campaign" (F-06.07). Pure, so it is unit-tested.
// The world is small (one DM), so keyword scoring over names, aliases, notes and
// session logs finds the right passages without paid embeddings. Only the best
// passages go to the model, each with a short ref it must cite.

export type SourceEntity = {
  id: string;
  name: string;
  type: string;
  aliases: string[];
  tags: string[];
  summary: string;
  status: string;
  fields: Record<string, string>;
  md: string;
  /** DM-only notes. Left out entirely for player audiences. */
  secret?: string;
  /** DM-only template fields (arcs, faction goals), for DM prompts only. Never in passages. */
  dmFields?: Record<string, string>;
  visibility: string;
};
export type SourceSession = { id: string; number: number; title: string; recap: string; in_world_date: string; play_date: string | null };
export type SourceEvent = { id: string; session_id: string; kind: string; text: string; entity_id: string | null };

export type Passage = {
  ref: string;
  kind: "entity" | "session" | "event";
  id: string;
  /** Session id for events, so a citation can open the session. */
  sessionId?: string;
  label: string;
  text: string;
  dmOnly: boolean;
};

const STOP = new Set(
  "a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its me my of on or our she so than that the their them then there these they this to us was we were what when where which who whom why will with would you your about after again all also any before did does done ever know said say tell".split(" "),
);

export function words(text: string): string[] {
  return (text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9']+/g) ?? [])
    .map((w) => w.replace(/'s$/, "").replace(/'/g, ""))
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** Split long text on paragraph breaks into pieces of about `size` characters. */
export function chunk(text: string, size = 1400): string[] {
  const t = text.trim();
  if (t.length <= size) return t ? [t] : [];
  const out: string[] = [];
  let cur = "";
  for (const para of t.split(/\n\s*\n/)) {
    if (cur && cur.length + para.length + 2 > size) {
      out.push(cur);
      cur = "";
    }
    if (para.length > size) {
      for (let i = 0; i < para.length; i += size) out.push(para.slice(i, i + size));
    } else cur = cur ? `${cur}\n\n${para}` : para;
  }
  if (cur) out.push(cur);
  return out;
}

const PLAYER_VISIBLE = new Set(["party", "players", "public"]);

/** Every passage the audience may see. Player audiences never get DM-only entries, secrets or session logs. */
export function buildPassages(
  input: { entities: SourceEntity[]; sessions: SourceSession[]; events: SourceEvent[] },
  audience: "dm" | "player" = "dm",
): Passage[] {
  const out: Passage[] = [];
  const names = new Map(input.entities.map((e) => [e.id, e.name]));
  let n = 0;
  for (const e of input.entities) {
    if (audience === "player" && !PLAYER_VISIBLE.has(e.visibility)) continue;
    const head = [
      `${e.name} (${e.type}${e.status && e.status !== "active" ? `, ${e.status}` : ""})`,
      e.aliases.length ? `Also called: ${e.aliases.join(", ")}` : "",
      e.tags.length ? `Tags: ${e.tags.join(", ")}` : "",
      e.summary,
      ...Object.entries(e.fields).filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v}`),
    ].filter(Boolean).join("\n");
    const parts = chunk(e.md);
    parts.forEach((p, i) => out.push({ ref: `E${++n}`, kind: "entity", id: e.id, label: e.name, text: i === 0 ? `${head}\n${p}` : `${e.name} (continued)\n${p}`, dmOnly: e.visibility === "dm" }));
    if (!parts.length) out.push({ ref: `E${++n}`, kind: "entity", id: e.id, label: e.name, text: head, dmOnly: e.visibility === "dm" });
    if (audience === "dm" && e.secret?.trim()) {
      for (const p of chunk(e.secret)) out.push({ ref: `E${++n}`, kind: "entity", id: e.id, label: `${e.name} (DM notes)`, text: `${e.name}, DM-only notes:\n${p}`, dmOnly: true });
    }
  }
  if (audience === "dm") {
    let s = 0;
    const bySession = new Map(input.sessions.map((x) => [x.id, x]));
    for (const x of input.sessions) {
      const head = `Session ${x.number}${x.title ? `: ${x.title}` : ""}${x.play_date ? ` (played ${x.play_date})` : ""}${x.in_world_date ? `, in-world ${x.in_world_date}` : ""}`;
      for (const p of chunk(x.recap)) out.push({ ref: `S${++s}`, kind: "session", id: x.id, sessionId: x.id, label: `Session ${x.number}`, text: `${head} recap:\n${p}`, dmOnly: true });
    }
    let v = 0;
    for (const ev of input.events) {
      if (!ev.text.trim()) continue;
      const sess = bySession.get(ev.session_id);
      const about = ev.entity_id ? names.get(ev.entity_id) : undefined;
      const label = sess ? `Session ${sess.number} log` : "Session log";
      out.push({
        ref: `L${++v}`,
        kind: "event",
        id: ev.id,
        sessionId: ev.session_id,
        label,
        text: `${label}, ${ev.kind}${about ? ` about ${about}` : ""}: ${ev.text}`,
        dmOnly: true,
      });
    }
  }
  return out;
}

/** Score passages for a question: word hits, extra for names and for rare words. */
export function rank(passages: Passage[], question: string, budgetChars = 48_000, max = 60): Passage[] {
  const q = [...new Set(words(question))];
  if (!q.length) return [];
  const docs = passages.map((p) => ({ p, w: words(p.text), l: words(p.label) }));
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set(d.w)) df.set(w, (df.get(w) ?? 0) + 1);
  const N = docs.length || 1;
  const scored = docs
    .map((d) => {
      let score = 0;
      const set = new Set(d.w);
      for (const term of q) {
        const idf = Math.log(1 + N / (1 + (df.get(term) ?? 0)));
        // Prefix match lets "smith" find "blacksmith's" partly and "cult" find "cultists".
        const hit = set.has(term) ? 1 : d.w.some((w) => w.startsWith(term) || (term.length > 4 && w.includes(term))) ? 0.6 : 0;
        score += hit * idf;
        if (d.l.includes(term)) score += 2 * idf;
      }
      return { p: d.p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const out: Passage[] = [];
  let used = 0;
  for (const { p } of scored) {
    if (out.length >= max || used + p.text.length > budgetChars) continue;
    out.push(p);
    used += p.text.length;
  }
  return out;
}

/** The passages as the model sees them. */
export function formatPassages(passages: Passage[]): string {
  return passages.map((p) => `<passage ref="${p.ref}">\n${p.text}\n</passage>`).join("\n");
}

/** Keep only citations that point at passages we sent, in first-use order. */
export function resolveCitations<C extends { ref: string }>(cites: C[], sent: Passage[]): (C & { passage: Passage })[] {
  const byRef = new Map(sent.map((p) => [p.ref, p]));
  const seen = new Set<string>();
  return cites.flatMap((c) => {
    const p = byRef.get(c.ref);
    if (!p || seen.has(c.ref)) return [];
    seen.add(c.ref);
    return [{ ...c, passage: p }];
  });
}

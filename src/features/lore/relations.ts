// Relationships and the relationship graph (F-01.05). Typed relations are lines in a
// "relations" field ("@[Ilse](id) sister — owes her a life") or rows in the relationships
// table (T-01.05.01) with attitude, note and since. Pure.

import { mentionEdges, relationTone } from "@/features/worldbuilding/graph";

export type RelRow = { id: string; name: string; type: string; fields: Record<string, string> };
export type RelEdge = {
  from: string;
  to: string;
  label: string;
  kind: Kind;
  source: "relations" | "bonds" | "member" | "leader" | "table";
  /** Table rows only. */
  id?: string;
  reverse?: string;
  attitude?: number;
  note?: string;
  since?: string;
};

/** A row of the relationships table (T-01.05.01). */
export type TableRel = { id: string; from_id: string; to_id: string; kind: string; label: string; reverse_label: string; attitude: number; note: string; since: string };

/** Relationship presets (T-01.05.02), each with words that pick it and how it reads the other way. */
export const KINDS = [
  { key: "family", label: "Family", words: /mother|father|parent|son\b|daughter|child|sister|brother|sibling|twin|aunt|uncle|cousin|niece|nephew|grand|spouse|husband|wife|married|adopt/i },
  { key: "romance", label: "Romance", words: /lover|love|romance|betrothed|sweetheart|ex\b|crush|flame/i },
  { key: "rivalry", label: "Rivalry", words: /rival|compet|grudge|jealous/i },
  { key: "enmity", label: "Enmity", words: /enemy|hate|foe|nemesis|feud|war|killed|vengeance|revenge/i },
  { key: "debt", label: "Debt", words: /owes|owed|debt|favou?r|loan/i },
  { key: "employment", label: "Employment", words: /employ|works for|boss|hired|servant|master|patron|client/i },
  { key: "membership", label: "Membership", words: /member|rank|joined|recruit/i },
  { key: "allegiance", label: "Allegiance", words: /ally|allied|serves|loyal|sworn|vassal|leads|leader|friend/i },
  { key: "mentorship", label: "Mentorship", words: /mentor|teacher|taught|student|apprentice|pupil/i },
  { key: "other", label: "Other", words: /$^/ },
] as const;
export type Kind = (typeof KINDS)[number]["key"];

export function kindOf(label: string): Kind {
  for (const k of KINDS) if (k.key !== "other" && k.words.test(label)) return k.key;
  return "other";
}

const REVERSE: [RegExp, string][] = [
  [/great[- ]?grand(mother|father|parent)/i, "great-grandchild"],
  [/great[- ]?grand(son|daughter|child)/i, "great-grandparent"],
  [/grand(mother|father|parent|ma|pa)/i, "grandchild"],
  [/grand(son|daughter|child)/i, "grandparent"],
  [/\b(aunt|uncle)\b/i, "niece or nephew"],
  [/\b(niece|nephew)\b/i, "aunt or uncle"],
  [/\bstep[- ]?(mother|father|parent)\b/i, "stepchild"],
  [/\bfoster[- ]?(mother|father|parent)\b/i, "foster child"],
  [/\badoptive[- ]?(mother|father|parent)\b/i, "adopted child"],
  [/\bstep[- ]?(son|daughter|child)\b/i, "stepparent"],
  [/\bfoster[- ]?(son|daughter|child)\b/i, "foster parent"],
  [/\badopted[- ]?(son|daughter|child)\b/i, "adoptive parent"],
  [/\b(mother|father|parent|mum|mom|dad)\b/i, "child"],
  [/\b(son|daughter|child)\b/i, "parent"],
  [/\bmentor|teacher\b/i, "student"],
  [/\b(student|apprentice|pupil)\b/i, "mentor"],
  [/\bis owed by\b/i, "owes"],
  [/\bowes\b/i, "is owed by"],
  [/\bworks for\b|\bservant\b|\bemployed by\b/i, "employs"],
  [/\bemploys\b|\bboss\b|\bmaster\b|\bpatron\b/i, "works for"],
  [/\bhas member\b/i, "member"],
  [/\bmember\b/i, "has member"],
  [/\bled by\b/i, "leads"],
  [/\bleads\b|\bleader\b/i, "led by"],
];

/** How a relation reads from the other side: "mother" → "child". Symmetric ones stay the same. */
export function reverseLabel(label: string): string {
  const head = label.split(/[—–:,(]/)[0].trim();
  for (const [re, rev] of REVERSE) if (re.test(head)) return rev;
  return head;
}

/** Every relationship in the world: relations and bonds lines, faction membership and leaders. */
export function relationEdges(rows: RelRow[], links: TableRel[] = []): RelEdge[] {
  const ids = new Set(rows.map((r) => r.id));
  const out: RelEdge[] = [];
  const seen = new Set<string>();
  const push = (e: Omit<RelEdge, "kind">, kind?: Kind) => {
    if (!ids.has(e.to) || !ids.has(e.from) || e.from === e.to) return;
    // A leader is often also a member, so the leader tie keeps its own key.
    const key = [e.from, e.to].sort().join("|") + "|" + (kind ?? kindOf(e.label)) + (e.source === "leader" ? "|leader" : "") + (e.id ? `|${e.id}` : "");
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...e, label: e.label.replace(/^[—–\s]+/, "") || "knows", kind: kind ?? kindOf(e.label) });
  };
  const kinds = new Set<string>(KINDS.map((k) => k.key));
  for (const l of links) {
    const kind = (kinds.has(l.kind) ? l.kind : kindOf(l.label)) as Kind;
    push({ from: l.from_id, to: l.to_id, label: l.label || KINDS.find((k) => k.key === kind)!.label.toLowerCase(), source: "table", id: l.id, reverse: l.reverse_label || undefined, attitude: l.attitude, note: l.note || undefined, since: l.since || undefined }, kind);
  }
  for (const r of rows) {
    for (const e of mentionEdges(r.id, r.fields.relations)) push({ ...e, label: e.label || "related", source: "relations" });
    for (const e of mentionEdges(r.id, r.fields.bonds)) push({ ...e, label: e.label || "knows", source: "bonds" }, kindOf(e.label) === "other" ? "allegiance" : undefined);
    for (const e of mentionEdges(r.id, r.fields.rivals)) push({ ...e, label: e.label || "rival", source: "relations" }, "rivalry");
    for (const e of mentionEdges(r.id, r.fields.allies)) push({ ...e, label: e.label || "ally", source: "relations" }, "allegiance");
    if (r.fields.member_of) push({ from: r.id, to: r.fields.member_of, label: r.fields.rank ? `member (${r.fields.rank})` : "member", source: "member" }, "membership");
    if (r.type === "faction" && r.fields.leader) push({ from: r.fields.leader, to: r.id, label: "leads", source: "leader" }, "membership");
  }
  return out;
}

export const tone = (e: RelEdge) => (e.attitude ? (e.attitude < 0 ? "rival" : "ally") : (e.kind === "enmity" || e.kind === "rivalry" ? "rival" : e.kind === "family" || e.kind === "romance" ? "ally" : relationTone(e.label)));

/** Members of a faction with their rank (T-01.05.05). */
export function members(factionId: string, rows: RelRow[]): { id: string; name: string; rank: string }[] {
  const leader = rows.find((f) => f.id === factionId)?.fields.leader;
  const out = rows.filter((r) => r.fields.member_of === factionId && r.id !== leader).map((r) => ({ id: r.id, name: r.name, rank: r.fields.rank ?? "" }));
  const lead = rows.find((r) => r.id === leader);
  return lead ? [{ id: lead.id, name: lead.name, rank: "Leader" }, ...out] : out;
}

export type Pos = { id: string; x: number; y: number };

/**
 * A small deterministic force layout: nodes start on a circle, edges pull, all nodes push.
 * Returns positions inside width × height with a margin.
 */
export function layout(ids: string[], edges: { from: string; to: string }[], width = 1000, height = 700, steps = 300): Pos[] {
  const n = ids.length;
  if (!n) return [];
  const at = new Map(ids.map((id, i) => [id, i]));
  const p = ids.map((_, i) => ({ x: Math.cos((2 * Math.PI * i) / n) * 300, y: Math.sin((2 * Math.PI * i) / n) * 300 }));
  const links = edges.map((e) => [at.get(e.from), at.get(e.to)]).filter((l): l is [number, number] => l[0] !== undefined && l[1] !== undefined);
  const k = 120;
  for (let s = 0; s < steps; s++) {
    const t = 20 * (1 - s / steps) + 0.5;
    const d = p.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = p[i].x - p[j].x || 0.01;
        const dy = p[i].y - p[j].y || 0.01;
        const dist = Math.max(Math.hypot(dx, dy), 1);
        const f = (k * k) / dist;
        d[i].x += (dx / dist) * f;
        d[i].y += (dy / dist) * f;
        d[j].x -= (dx / dist) * f;
        d[j].y -= (dy / dist) * f;
      }
    for (const [a, b] of links) {
      const dx = p[a].x - p[b].x;
      const dy = p[a].y - p[b].y;
      const dist = Math.max(Math.hypot(dx, dy), 1);
      const f = (dist * dist) / k;
      d[a].x -= (dx / dist) * f;
      d[a].y -= (dy / dist) * f;
      d[b].x += (dx / dist) * f;
      d[b].y += (dy / dist) * f;
    }
    for (let i = 0; i < n; i++) {
      // Gentle pull to the middle keeps unlinked nodes on screen.
      d[i].x -= p[i].x * 0.05;
      d[i].y -= p[i].y * 0.05;
      const len = Math.max(Math.hypot(d[i].x, d[i].y), 1);
      p[i].x += (d[i].x / len) * Math.min(len, t);
      p[i].y += (d[i].y / len) * Math.min(len, t);
    }
  }
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Wider side margins leave room for names drawn under the dots.
  const mx = 150;
  const my = 60;
  const sx = x1 - x0 || 1;
  const sy = y1 - y0 || 1;
  const out = ids.map((id, i) => ({
    id,
    x: n === 1 ? width / 2 : mx + ((p[i].x - x0) / sx) * (width - 2 * mx),
    y: n === 1 ? height / 2 : my + ((p[i].y - y0) / sy) * (height - 2 * my - 30),
  }));
  // Names sit under the dots; nudge apart any two whose names would overlap.
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const a = out[i];
        const b = out[j];
        if (Math.abs(a.x - b.x) >= 220 || Math.abs(a.y - b.y) >= 70) continue;
        moved = true;
        const up = a.y <= b.y ? a : b;
        const down = up === a ? b : a;
        up.y = Math.max(my, up.y - 12);
        down.y = Math.min(height - my - 30, down.y + 12);
      }
    if (!moved) break;
  }
  return out;
}

export type Box = { x: number; y: number; w: number; h: number };
export type LabelSpot = { x: number; y: number; w: number; h: number; lines: string[]; anchor: { x: number; y: number }; far: boolean };

/** Splits a tie label into at most two short lines for a label chip. */
export function wrapLabel(text: string, max = 24): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  const out = lines.slice(0, 2).map((l) => (l.length > max ? l.slice(0, max - 1) + "…" : l));
  if (lines.length > 2) out[1] = (out[1].length >= max ? out[1].slice(0, max - 1) : out[1]) + "…";
  return out;
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Does segment p→q pass through box b? (Sampled; good enough for scoring.) */
function crosses(b: Box, p: { x: number; y: number }, q: { x: number; y: number }) {
  for (let i = 0; i <= 20; i++) {
    const x = p.x + ((q.x - p.x) * i) / 20;
    const y = p.y + ((q.y - p.y) * i) / 20;
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return true;
  }
  return false;
}

/**
 * Places a label chip for each tie beside its line, not on it, avoiding dots,
 * names, other chips and other lines (note #180). Chips are measured roughly
 * from character count at the given font size.
 */
export function placeLabels(
  ties: { a: { x: number; y: number }; b: { x: number; y: number }; text: string }[],
  nodes: { x: number; y: number; name: string; faded?: boolean }[],
  lines: { a: { x: number; y: number }; b: { x: number; y: number }; faded?: boolean }[],
  { width = 1000, height = 700, font = 17 } = {},
): LabelSpot[] {
  // Faded entries (not tied to the picked one) are background: chips may sit over them.
  const charW = font * 0.6;
  const lineH = font + 6;
  const pad = 6;
  const dots = nodes.map((n) => ({ x: n.x - 22, y: n.y - 22, w: 44, h: 44, faded: !!n.faded }));
  const names = nodes.map((n) => {
    const w = Math.min(n.name.length, 22) * 24 * 0.6 + 12;
    return { x: n.x - w / 2, y: n.y + 14, w, h: 32, faded: !!n.faded };
  });
  const out: LabelSpot[] = [];
  for (const t of ties) {
    const lns = wrapLabel(t.text);
    const w = Math.max(...lns.map((l) => l.length), 1) * charW + 24;
    const h = lns.length * lineH + 10;
    const dx = t.b.x - t.a.x;
    const dy = t.b.y - t.a.y;
    const len = Math.max(Math.hypot(dx, dy), 1);
    const nx = -dy / len;
    const ny = dx / len;
    // How far the chip's centre must sit from the line so its edge clears it.
    const clear = (Math.abs(nx) * w) / 2 + (Math.abs(ny) * h) / 2 + 8;
    let best: { box: Box; score: number; anchor: { x: number; y: number }; far: boolean } | null = null;
    for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78])
      for (const side of [1, -1])
        for (const extra of [0, 20, 45, 80, 120]) {
          const ax = t.a.x + dx * f;
          const ay = t.a.y + dy * f;
          const cx = ax + nx * side * (clear + extra);
          const cy = ay + ny * side * (clear + extra);
          const box = {
            x: Math.min(Math.max(cx - w / 2, 4), width - w - 4),
            y: Math.min(Math.max(cy - h / 2, 4), height - h - 4),
            w,
            h,
          };
          const grown = { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad };
          let score = Math.abs(f - 0.5) * 60 + extra * 1.2;
          for (const b of dots) if (overlap(grown, b) > 0) score += b.faded ? 300 : 100000;
          for (const l of out) if (overlap(grown, l) > 0) score += 50000 + overlap(grown, l);
          for (const b of names) score += overlap(grown, b) * (b.faded ? 0.3 : 8);
          for (const l of lines) if (crosses(box, l.a, l.b)) score += l.faded ? 40 : 2000;
          if (!best || score < best.score) best = { box, score, anchor: { x: ax, y: ay }, far: extra >= 45 };
        }
    const b = best!;
    out.push({ ...b.box, lines: lns, anchor: b.anchor, far: b.far });
  }
  return out;
}

/**
 * Focus view (note #180): the picked entry in the middle, its ties on an oval around it, in
 * the same directions they had in the full web. Leaves room for every tie's label.
 */
export function focusLayout(center: string, around: string[], base: Map<string, { x: number; y: number }>, width = 1000, height = 700): Map<string, { x: number; y: number }> {
  const cx = width / 2;
  const cy = height / 2 - 15;
  const c = base.get(center) ?? { x: cx, y: cy };
  const n = around.length;
  const out = new Map([[center, { x: cx, y: cy }]]);
  if (!n) return out;
  const angle = (id: string) => {
    const p = base.get(id);
    return p ? Math.atan2(p.y - c.y, p.x - c.x) : 0;
  };
  const sorted = [...around].sort((a, b) => angle(a) - angle(b));
  // Even spacing, turned to match where the first one sat.
  const start = angle(sorted[0]);
  const rx = n <= 2 ? 300 : 340;
  const ry = n <= 2 ? 200 : 255;
  sorted.forEach((id, i) => {
    const t = start + (2 * Math.PI * i) / n + (n === 2 ? 0 : 0);
    out.set(id, { x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry });
  });
  return out;
}

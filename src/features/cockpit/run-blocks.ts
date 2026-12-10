// Run around blocks (switch plan, Stage 4). Pure, so it is unit-tested.
// Reads tonight's blocks from `sessions.prep` (the contract Stage 3 writes), the outcome taps
// Run saves for the After page, and turns a block's text fields into table-ready pieces.

import { extractMentions } from "@/lib/markdown";
import type { SearchEntry } from "@/features/lore/search";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ids = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && UUID.test(x)))].slice(0, max) : [];
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** A planned reveal from prep: due during a block, optionally tied to a secret entry. */
export type PlannedReveal = { blockId: string; secretId?: string; text: string };

/** `sessions.prep.blocks`, owned by Prep (Stage 3). Missing or malformed parts read as empty. */
export type RunPlan = { order: string[]; spares: string[]; reveals: PlannedReveal[] };

export function readRunPlan(prep: unknown): RunPlan {
  const b = prep && typeof prep === "object" ? (prep as { blocks?: unknown }).blocks : undefined;
  const raw = (b && typeof b === "object" && !Array.isArray(b) ? b : {}) as Record<string, unknown>;
  const order = ids(raw.order, 30);
  const spares = ids(raw.spares, 10).filter((id) => !order.includes(id));
  const reveals: PlannedReveal[] = Array.isArray(raw.reveals)
    ? raw.reveals
        .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
        .map((r) => ({ blockId: text(r.blockId, 40), secretId: typeof r.secretId === "string" && UUID.test(r.secretId) ? r.secretId : undefined, text: text(r.text, 500).trim() }))
        .filter((r) => UUID.test(r.blockId) && (r.text || r.secretId))
        .slice(0, 50)
    : [];
  return { order, spares, reveals };
}

/** One outcome tap: a bookmark the After page (Stage 5) reads, with the time it happened. */
export type OutcomeTap = { blockId: string; outcome: string; at: string; note?: string };

export function readTaps(prep: unknown): OutcomeTap[] {
  const raw = prep && typeof prep === "object" ? (prep as { taps?: unknown }).taps : undefined;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is Record<string, unknown> => !!t && typeof t === "object")
    .map((t) => ({ blockId: text(t.blockId, 40), outcome: text(t.outcome, 300).trim(), at: text(t.at, 40), ...(typeof t.note === "string" && t.note.trim() ? { note: t.note.trim().slice(0, 1000) } : {}) }))
    .filter((t) => UUID.test(t.blockId) && t.outcome && !Number.isNaN(Date.parse(t.at)))
    .slice(-200);
}

/** A block as Run shows it: its open fields and its DM-only fields merged. */
export type RunBlock = {
  id: string;
  name: string;
  summary: string;
  type: string;
  variant: string;
  job: string;
  fields: Record<string, string>;
};

export type Outcome = { text: string; next: string | null; nextName?: string };

const STRIP_ARROW = /\s*(?:→|->|=>)\s*(.+)$/;

/**
 * One outcome per line. "→ Name" (or "->") at the end, a mention, or another block's name in
 * the line points it at that block. Otherwise it points at the block after this one tonight.
 */
export function parseOutcomes(raw: string | undefined, self: string, tonight: RunBlock[]): Outcome[] {
  const others = tonight.filter((b) => b.id !== self);
  const at = tonight.findIndex((b) => b.id === self);
  const fallback = at >= 0 && at + 1 < tonight.length ? tonight[at + 1] : null;
  const lower = (s: string) => s.toLowerCase().trim();
  return (raw ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((line) => {
      const arrow = line.match(STRIP_ARROW);
      const mention = extractMentions(line).find((m) => others.some((b) => b.id === m.id));
      let hit = mention ? others.find((b) => b.id === mention.id) : undefined;
      if (!hit && arrow) hit = others.find((b) => lower(b.name) === lower(arrow[1].replace(/@\[([^\]]+)\]\([^)]+\)/, "$1")));
      if (!hit) hit = others.find((b) => b.name.length > 3 && lower(line).includes(lower(b.name)));
      const shown = (arrow && hit ? line.replace(STRIP_ARROW, "") : line).replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
      const next = hit ?? fallback;
      return { text: shown, next: next?.id ?? null, nextName: next?.name };
    });
}

export type NpcLine = { who: string; whoId?: string; line: string };

/** "@[Name](id): line" or "Name: line", one per line. Lines without a speaker keep who empty. */
export function parseNpcLines(raw: string | undefined): NpcLine[] {
  return (raw ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((l) => {
      const m = l.match(/^@\[([^\]]+)\]\(([^)]+)\)\s*[:—-]\s*(.+)$/);
      if (m) return { who: m[1], whoId: m[2], line: m[3].trim() };
      const plain = l.match(/^([^:]{1,40}):\s*(.+)$/);
      if (plain) return { who: plain[1].trim(), line: plain[2].trim() };
      return { who: "", line: l };
    });
}

/** The scene kit: what "Set the scene" applies. Empty parts are left alone. */
export type SceneKit = { music?: string; sound?: string; picture?: string };

export function sceneKit(b: Pick<RunBlock, "fields">): SceneKit {
  const f = b.fields;
  const kit: SceneKit = {};
  if (f.scene_music?.trim()) kit.music = f.scene_music.trim();
  if (f.scene_sound?.trim()) kit.sound = f.scene_sound.trim();
  if (f.scene_picture?.trim()) kit.picture = f.scene_picture.trim();
  return kit;
}

export const hasKit = (k: SceneKit) => !!(k.music || k.sound || k.picture);

/**
 * Planned reveals for the block in play first, then ones from earlier blocks that haven't been
 * marked done (they're overdue). Later blocks' reveals wait.
 */
export function dueReveals(reveals: PlannedReveal[], order: string[], current: string | null, done: Set<string>): (PlannedReveal & { key: string; overdue: boolean })[] {
  const at = current ? order.indexOf(current) : -1;
  const keyed = reveals.map((r, i) => ({ ...r, key: revealKey(r, i) })).filter((r) => !done.has(r.key));
  const now = keyed.filter((r) => r.blockId === current).map((r) => ({ ...r, overdue: false }));
  const late = keyed.filter((r) => r.blockId !== current && order.indexOf(r.blockId) >= 0 && order.indexOf(r.blockId) < at).map((r) => ({ ...r, overdue: true }));
  return [...now, ...late];
}

export const revealKey = (r: PlannedReveal, i: number) => r.secretId ?? `${r.blockId}:${i}`;

const STOP = new Set("the a an and or of to in on at for with from by is are was were be this that it its their they them his her he she you your our we as into over under than then when what who why how not no yes".split(" "));
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z][a-z'-]{2,}/g)?.filter((w) => !STOP.has(w)) ?? []);

/**
 * Two or three wiki entries that fit the block in play: entries it mentions first, then the
 * ones sharing the most words with it. Never the block itself, other blocks, or PCs.
 */
export function fittingLinks(b: RunBlock, index: SearchEntry[], max = 3): SearchEntry[] {
  const all = Object.values(b.fields).join("\n") + "\n" + b.name + "\n" + b.summary;
  const skip = (e: SearchEntry) => e.id === b.id || e.type === "block" || e.type === "pc" || e.type === "inbox";
  const mentioned = [...new Set(extractMentions(all).map((m) => m.id))].map((id) => index.find((e) => e.id === id)).filter((e): e is SearchEntry => !!e && !skip(e));
  if (mentioned.length >= max) return mentioned.slice(0, max);
  const mine = words(all.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1"));
  const scored = index
    .filter((e) => !skip(e) && !mentioned.some((m) => m.id === e.id))
    .map((e) => {
      const theirs = words(`${e.name} ${e.aliases.join(" ")} ${e.tags.join(" ")} ${e.summary}`);
      let score = 0;
      for (const w of theirs) if (mine.has(w)) score += 1;
      // A name said out loud in the block counts most.
      if (e.name.length > 3 && all.toLowerCase().includes(e.name.toLowerCase())) score += 5;
      return { e, score };
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
  return [...mentioned, ...scored.map((x) => x.e)].slice(0, max);
}

/** Swap a spare in right after the block in play. The spare leaves the spares list. */
export function swapIn(plan: Pick<RunPlan, "order" | "spares">, spare: string, current: string | null): { order: string[]; spares: string[] } {
  const order = plan.order.filter((id) => id !== spare);
  const at = current ? order.indexOf(current) : -1;
  order.splice(at + 1, 0, spare);
  return { order, spares: plan.spares.filter((id) => id !== spare) };
}

/** The block to open on: the one after the last tapped block, else the first. */
export function startingBlock(order: string[], taps: OutcomeTap[]): string | null {
  if (!order.length) return null;
  for (let i = taps.length - 1; i >= 0; i--) {
    const at = order.indexOf(taps[i].blockId);
    if (at >= 0) return order[Math.min(at, order.length - 1)];
  }
  return order[0];
}

/** Marker a reveal puts in a player nudge so the phone can link to the wiki entry. */
const WIKI_MARK = /\s*\[\[wiki:([0-9a-f-]{36})\]\]\s*$/i;

export function revealNudge(name: string, entityId: string) {
  return `Just revealed: ${name.slice(0, 300)} [[wiki:${entityId}]]`;
}

/** A nudge as players read it: the text without the marker, plus the wiki entry it points at. */
export function readNudge(raw: string): { text: string; entityId?: string } {
  const m = raw.match(WIKI_MARK);
  return m ? { text: raw.replace(WIKI_MARK, ""), entityId: m[1] } : { text: raw };
}

/** A block as tonight's reskin shows it: its name, read-aloud and NPC lines (current block and Up next). */
export function reskinned<B extends { id: string; name: string; fields: Record<string, string | undefined> }>(block: B, reskins: Record<string, { name?: string; read_aloud?: string; npc_lines?: string }>): B {
  const r = reskins[block.id];
  return r ? { ...block, name: r.name || block.name, fields: { ...block.fields, read_aloud: r.read_aloud, npc_lines: r.npc_lines } } : block;
}

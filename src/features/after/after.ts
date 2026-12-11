// After the session (switch plan Stage 5). Pure, so it is unit-tested.
// The flow: transcript → cooldown → recap → world updates one by one → share → back to the shelf.
// Everything the DM types is kept in sessions.debrief.after, next to the M2 debrief choices.

import type { AppearanceRole } from "@/lib/supabase/types";
import { ROLE_LABEL, type DebriefEntity, type Proposal } from "@/features/memory/debrief";
import type { StoryRow } from "@/features/sessions/prep";

export const STEPS = [
  { key: "transcript", title: "Recording and transcript", short: "Transcript" },
  { key: "cooldown", title: "Cooldown", short: "Cooldown" },
  { key: "recap", title: "Recap", short: "Recap" },
  { key: "updates", title: "World updates", short: "World" },
  { key: "share", title: "Share with players", short: "Share" },
  { key: "shelf", title: "Back to the shelf", short: "Shelf" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];

/** The DM's three questions after the players' round (Carter, flows Q18). */
export const PROMPTS = [
  { key: "best", label: "Best moment", hint: "The bit you'd tell a friend about" },
  { key: "surprise", label: "What surprised you", hint: "Something the players did that you didn't plan for" },
  { key: "cared", label: "What the players cared about", hint: "Who or what they kept coming back to" },
] as const;
export type PromptKey = (typeof PROMPTS)[number]["key"];

export type StarWish = { star: string; wish: string };
export type Cooldown = { stars: Record<string, StarWish> } & Record<PromptKey, string>;
export type Verdict = "accepted" | "skipped";
export type ShelfChoice = "next" | "shelf";

export type After = {
  step: StepKey;
  cooldown: Cooldown;
  /** World update cards the DM answered, by card key. */
  updates: Record<string, Verdict>;
  /** Unused blocks and open threads: carry to the next session, or leave on the shelf. */
  shelf: Record<string, ShelfChoice>;
  /** AI or hand-made update cards that don't come from the table log. */
  extra: Update[];
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function emptyAfter(): After {
  return { step: "transcript", cooldown: { stars: {}, best: "", surprise: "", cared: "" }, updates: {}, shelf: {}, extra: [] };
}

export function readAfter(raw: unknown): After {
  const r = obj(raw);
  const c = obj(r.cooldown);
  const stars: Record<string, StarWish> = {};
  for (const [k, v] of Object.entries(obj(c.stars)).slice(0, 20)) {
    const s = obj(v);
    const sw = { star: str(s.star, 1000), wish: str(s.wish, 1000) };
    if (sw.star || sw.wish) stars[k] = sw;
  }
  const updates: Record<string, Verdict> = {};
  for (const [k, v] of Object.entries(obj(r.updates))) if (v === "accepted" || v === "skipped") updates[k] = v;
  const shelf: Record<string, ShelfChoice> = {};
  for (const [k, v] of Object.entries(obj(r.shelf))) if (v === "next" || v === "shelf") shelf[k] = v;
  const step = STEPS.some((s) => s.key === r.step) ? (r.step as StepKey) : "transcript";
  const extra = Array.isArray(r.extra) ? r.extra.map(readUpdate).filter((u): u is Update => !!u).slice(0, 40) : [];
  return {
    step,
    cooldown: { stars, best: str(c.best, 2000), surprise: str(c.surprise, 2000), cared: str(c.cared, 2000) },
    updates,
    shelf,
    extra,
  };
}

/** Cooldown filled enough to move on: at least one star or wish, or one of the DM's answers. */
export function cooldownStarted(c: Cooldown) {
  return Object.values(c.stars).some((s) => s.star.trim() || s.wish.trim()) || PROMPTS.some((p) => c[p.key].trim());
}

/** The cooldown as plain notes, for the recap prompt and the non-AI draft. */
export function cooldownNotes(c: Cooldown, pcs: { id: string; name: string }[]) {
  const name = new Map(pcs.map((p) => [p.id, p.name]));
  const lines: string[] = [];
  for (const [id, s] of Object.entries(c.stars)) {
    const who = name.get(id) ?? "A player";
    if (s.star.trim()) lines.push(`${who} loved: ${s.star.trim()}`);
    if (s.wish.trim()) lines.push(`${who} wishes: ${s.wish.trim()}`);
  }
  for (const p of PROMPTS) if (c[p.key].trim()) lines.push(`DM, ${p.label.toLowerCase()}: ${c[p.key].trim()}`);
  return lines;
}

// ── Run outcome taps and tonight's blocks (Stage 3/4 contracts, read defensively) ──

export type Tap = { blockId: string; outcome: string; at: string; note?: string };
export type Blocks = { order: string[]; spares: string[]; reveals: { blockId: string; secretId?: string; text: string }[] };

export function readTaps(prep: unknown): Tap[] {
  const raw = obj(prep).taps;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t) => obj(t))
    .filter((t) => typeof t.blockId === "string" && typeof t.at === "string")
    .map((t) => ({ blockId: t.blockId as string, outcome: str(t.outcome, 300), at: t.at as string, ...(str(t.note, 1000) ? { note: str(t.note, 1000) } : {}) }))
    .sort((a, b) => a.at.localeCompare(b.at));
}

export function readBlocks(prep: unknown): Blocks {
  const b = obj(obj(prep).blocks);
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const reveals = Array.isArray(b.reveals)
    ? b.reveals.map(obj).filter((r) => typeof r.blockId === "string").map((r) => ({ blockId: r.blockId as string, secretId: typeof r.secretId === "string" ? r.secretId : undefined, text: str(r.text, 500) }))
    : [];
  return { order: ids(b.order), spares: ids(b.spares), reveals };
}

/** Taps as lines for the recap: "Block name → outcome (note)", in play order. */
export function tapLines(taps: Tap[], names: Map<string, string>) {
  return taps.map((t) => `${names.get(t.blockId) ?? "A block"} → ${t.outcome || "done"}${t.note ? ` (${t.note})` : ""}`);
}

/** Tonight's blocks that never got an outcome tap, in plan order (spares after). */
export function unusedBlocks(blocks: Blocks, taps: Tap[]) {
  const played = new Set(taps.map((t) => t.blockId));
  return [...new Set([...blocks.order, ...blocks.spares])].filter((id) => !played.has(id));
}

/** Open threads, hottest first. */
export function openThreads(story: StoryRow[]) {
  const rank: Record<string, number> = { hot: 0, open: 1, cooling: 2 };
  return story.filter((r) => r.type === "thread" && r.status in rank).sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
}

// ── World update cards, OK'd one by one ──

export type Update =
  | { key: string; kind: "appearance"; entityId: string; name: string; type: string; role: AppearanceRole; note: string }
  | { key: string; kind: "improvised"; entityId: string; name: string; type: string }
  | { key: string; kind: "secret"; entityId: string; name: string; why: string }
  | { key: string; kind: "clock"; entityId: string; name: string; by: number; why: string }
  | { key: string; kind: "thread"; name: string; why: string }
  | { key: string; kind: "new_entry"; name: string; type: NewEntryType; summary: string };

/** What "New in the world" can add (usage test pick, Dec 10): people, places, items and groups named tonight. */
export const NEW_ENTRY_TYPES = [
  { key: "npc", label: "NPC" },
  { key: "location", label: "Place" },
  { key: "item", label: "Item" },
  { key: "faction", label: "Group" },
] as const;
export type NewEntryType = (typeof NEW_ENTRY_TYPES)[number]["key"];
export const isNewEntryType = (t: unknown): t is NewEntryType => NEW_ENTRY_TYPES.some((x) => x.key === t);

/** The key a new entry is stored under: one per type and name, so a second draft never doubles it. */
export const newEntryKey = (type: string, name: string) => `new:${type}:${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}`;

/** "New in the world": AI-found names from tonight that the wiki doesn't have yet, in the order found. */
export function newEntries(extra: Update[], known: string[]): Extract<Update, { kind: "new_entry" }>[] {
  const have = new Set(known.map((n) => n.trim().toLowerCase()));
  return extra.filter((u): u is Extract<Update, { kind: "new_entry" }> => u.kind === "new_entry" && !have.has(u.name.trim().toLowerCase()));
}

function readUpdate(raw: unknown): Update | null {
  const u = obj(raw);
  const key = str(u.key, 80);
  const name = str(u.name, 200);
  if (!key || !name) return null;
  if (u.kind === "thread") return { key, kind: "thread", name, why: str(u.why, 500) };
  if (u.kind === "new_entry") return isNewEntryType(u.type) ? { key, kind: "new_entry", name, type: u.type, summary: str(u.summary, 300) } : null;
  if (typeof u.entityId !== "string") return null;
  if (u.kind === "secret") return { key, kind: "secret", entityId: u.entityId, name, why: str(u.why, 500) };
  if (u.kind === "clock") {
    const by = Math.max(-6, Math.min(6, Math.round(Number(u.by) || 1)));
    return { key, kind: "clock", entityId: u.entityId, name, by, why: str(u.why, 500) };
  }
  return null;
}

/** What each card says, in plain words. */
export function describe(u: Update): { label: string; title: string; detail: string; accept: string } {
  switch (u.kind) {
    case "appearance":
      return { label: u.type === "npc" ? "NPC" : u.type === "item" ? "Item" : u.type === "location" ? "Place" : "In the story", title: u.name, detail: `${ROLE_LABEL[u.role]} this session${u.note ? `: ${u.note}` : ""}`, accept: "Add to the record" };
    case "improvised":
      return { label: u.type === "npc" ? "New NPC" : "Made up tonight", title: u.name, detail: "You made this up at the table. Keep it in the world?", accept: "Keep it" };
    case "secret":
      return { label: "Secret revealed", title: u.name, detail: `${u.why ? `${u.why} ` : ""}Mark it revealed and show it in the players' wiki.`, accept: "Reveal to players" };
    case "clock":
      return { label: "Clock", title: u.name, detail: `${u.by > 0 ? "Advance" : "Roll back"} ${Math.abs(u.by)} ${Math.abs(u.by) === 1 ? "segment" : "segments"}${u.why ? `: ${u.why}` : ""}`, accept: u.by > 0 ? "Tick it" : "Roll it back" };
    case "thread":
      return { label: "New thread", title: u.name, detail: u.why || "A new open question from tonight.", accept: "Add thread" };
    case "new_entry":
      return { label: `New ${NEW_ENTRY_TYPES.find((t) => t.key === u.type)?.label ?? "entry"}`, title: u.name, detail: u.summary, accept: "Add" };
  }
}

/**
 * Every card for tonight, strongest first: secrets, new things, clocks, threads, then who and what
 * showed up. Sources: the debrief proposals from the table log, things improvised tonight, planned
 * reveals on blocks that got an outcome tap, and AI suggestions (`extra`).
 */
export function buildUpdates(input: {
  proposals: Proposal[];
  improvised: DebriefEntity[];
  story: StoryRow[];
  blocks: Blocks;
  taps: Tap[];
  extra: Update[];
  /** Secrets players can already see (visibility above DM-only). Run's Reveal marks a secret
   * revealed but leaves it DM-only, so "revealed" alone doesn't mean it's in the players' wiki. */
  published?: string[];
}): Update[] {
  const published = new Set(input.published ?? []);
  const secrets = new Map(input.story.filter((r) => r.type === "secret").map((r) => [r.id, r]));
  const out: Update[] = [];
  const seen = new Set<string>();
  const push = (u: Update) => {
    if (seen.has(u.key)) return;
    seen.add(u.key);
    out.push(u);
  };

  const played = new Set(input.taps.map((t) => t.blockId));
  const secretWhy = new Map<string, string>();
  for (const r of input.blocks.reveals) if (r.secretId && played.has(r.blockId) && secrets.has(r.secretId)) secretWhy.set(r.secretId, "Planned reveal on a block you played.");
  for (const p of input.proposals) if (p.role === "revealed" && secrets.has(p.entityId)) secretWhy.set(p.entityId, "You logged it as revealed.");
  for (const u of input.extra) if (u.kind === "secret" && secrets.has(u.entityId) && !secretWhy.has(u.entityId)) secretWhy.set(u.entityId, u.why);
  for (const [id, why] of secretWhy) {
    const s = secrets.get(id);
    // A planned reveal can point at a secret archived since; campaignStory leaves those out.
    if (!s || (s.status === "revealed" && published.has(id))) continue;
    push({ key: `secret:${id}`, kind: "secret", entityId: id, name: s.name, why });
  }

  for (const e of input.improvised) push({ key: `improvised:${e.id}`, kind: "improvised", entityId: e.id, name: e.name, type: e.type });
  for (const u of input.extra) if (u.kind === "clock") push({ ...u, key: `clock:${u.entityId}` });
  const threads = new Set(input.story.filter((r) => r.type === "thread").map((r) => r.name.trim().toLowerCase()));
  for (const u of input.extra) if (u.kind === "thread" && !threads.has(u.name.trim().toLowerCase())) push(u);

  const improvised = new Set(input.improvised.map((e) => e.id));
  for (const p of input.proposals) {
    if (improvised.has(p.entityId) || secretWhy.has(p.entityId)) continue;
    push({ key: `appearance:${p.entityId}`, kind: "appearance", entityId: p.entityId, name: p.name, type: p.type, role: p.role, note: p.note });
  }
  return out;
}

/** Next card to answer, or null when every card has a verdict. */
export function nextUpdate(updates: Update[], verdicts: Record<string, Verdict>) {
  return updates.find((u) => !verdicts[u.key]) ?? null;
}

/** Which steps are done, for the step list. */
export function stepDone(key: StepKey, s: { transcript: boolean; after: After; recap: string; updates: Update[]; sharedAt: string | null; shelfIds: string[] }) {
  switch (key) {
    case "transcript":
      return s.transcript;
    case "cooldown":
      return cooldownStarted(s.after.cooldown);
    case "recap":
      return s.recap.trim().length > 0;
    case "updates":
      return s.updates.length > 0 && !nextUpdate(s.updates, s.after.updates);
    case "share":
      return !!s.sharedAt;
    case "shelf":
      return s.shelfIds.length > 0 && s.shelfIds.every((id) => s.after.shelf[id]);
  }
}

/** Stitch the cooldown and taps into a plain recap when there's no AI. Short sentences, players' view. */
export function plainRecap(input: { taps: string[]; cooldown: string[]; logDraft: string }) {
  const parts = [input.logDraft.trim()];
  if (input.taps.length) parts.push(`**Scenes.** ${input.taps.map((t) => t.replace(/ → /, ": ")).join(". ")}.`);
  const best = input.cooldown.find((l) => l.startsWith("DM, best moment:"));
  if (best) parts.push(`**Best moment.** ${best.replace("DM, best moment: ", "")}`);
  return parts.filter(Boolean).join("\n\n");
}

/**
 * The recap as the DM edits it: no bold marks (Carter, review #351). Wiki links stay as
 * `@[Name](id)`; the editor shows only the name and links new ones with @ (review #413).
 */
export function recapEditable(md: string) {
  return md.replace(/\*\*/g, "");
}

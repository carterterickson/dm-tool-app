// Approval inbox (F-06.05) and player lore pitches (F-10.04). Pure, so it is unit-tested.
import { TYPES } from "@/features/lore/registry";
import type { ProposalCommentRow, ProposalRow, ProposalSource, ProposalStatus } from "@/lib/supabase/types-proposals";

export type Proposal = ProposalRow & { comments: ProposalCommentRow[]; targetName?: string; sessionNumber?: number };

export const SOURCE_LABEL: Record<ProposalSource, string> = { player: "Player", transcript: "Transcript", ai: "Assistant", dm: "You" };
export const STATUS_LABEL: Record<ProposalStatus, string> = {
  pending: "Waiting",
  changes: "Changes asked",
  approved: "Approved",
  belief: "Approved as rumor",
  rejected: "Not used",
};

/** Lore players may pitch: the world's public kinds of entry, never DM tools like secrets or clues. */
const PITCHABLE = ["lore", "npc", "location", "faction", "item", "deity", "culture", "church", "event", "creature", "language", "plane", "shop", "magic"];
export const PITCH_TYPES = PITCHABLE.flatMap((key) => {
  const t = TYPES.find((x) => x.key === key);
  return t ? [{ key: t.key, label: t.label }] : [];
});
export const isPitchType = (t: string) => PITCH_TYPES.some((x) => x.key === t);

export const AUTHORED_TAG = "player-authored";
export const RUMOR_TAG = "rumor";

export type Verdict = "approved" | "belief";
export type Edits = { name?: string; type?: string; body?: string };

const clean = (s: string) => s.replace(/\r\n/g, "\n").trim();

/** First sentence or line of a pitch, for the entry's summary. */
export function summaryOf(body: string) {
  const first = clean(body).split("\n").find((l) => l.trim()) ?? "";
  const sentence = first.match(/^(.{1,240}?[.!?])(\s|$)/)?.[1] ?? first;
  return sentence.replace(/[*_`>#]/g, "").trim().slice(0, 240);
}

export function creditLine(p: Pick<ProposalRow, "source" | "author_name">, as: Verdict, kind: "new" | "addition") {
  const who = p.source === "player" ? p.author_name || "a player" : SOURCE_LABEL[p.source].toLowerCase();
  if (as === "belief") return `_Rumor, ${p.source === "player" ? "told by" : "from"} ${who}. It may not be true._`;
  return kind === "new" ? `_Pitched by ${who}._` : `_Added by ${who}._`;
}

/** The new entry an approved "new" pitch becomes. Players' pitches are tagged and credited. */
export function newEntity(p: ProposalRow, as: Verdict, edits: Edits = {}) {
  const body = clean(edits.body ?? p.body);
  const tags = [p.source === "player" ? AUTHORED_TAG : "", as === "belief" ? RUMOR_TAG : ""].filter(Boolean);
  return {
    type: edits.type || p.entity_type,
    name: clean(edits.name ?? p.name).slice(0, 200),
    summary: summaryOf(body),
    md: `${body}\n\n${creditLine(p, as, "new")}`,
    tags,
  };
}

/** The target's text after an approved "addition": the pitch appended under a credit line. */
export function appendAddition(md: string, p: ProposalRow, as: Verdict, edits: Edits = {}) {
  const add = clean(edits.body ?? p.body);
  const block = as === "belief" ? add.split("\n").map((l) => `> ${l}`).join("\n") : add;
  return [clean(md), `${block}\n\n${creditLine(p, as, "addition")}`].filter(Boolean).join("\n\n");
}

export function mergeTags(tags: string[], p: ProposalRow, as: Verdict) {
  const add = [p.source === "player" ? AUTHORED_TAG : "", as === "belief" ? RUMOR_TAG : ""].filter(Boolean);
  return [...new Set([...tags, ...add])].slice(0, 20);
}

export type Filter = "all" | ProposalSource;

/** Waiting first (oldest first, so nothing starves), then decided (newest first). */
export function inboxOrder(list: Proposal[], filter: Filter = "all") {
  const shown = list.filter((p) => filter === "all" || p.source === filter);
  const open = shown.filter((p) => p.status === "pending" || p.status === "changes").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const done = shown.filter((p) => p.status !== "pending" && p.status !== "changes").sort((a, b) => (b.decided_at ?? b.updated_at).localeCompare(a.decided_at ?? a.updated_at));
  return { open, done };
}

export function counts(list: Proposal[]) {
  const out: Record<Filter, number> = { all: 0, player: 0, transcript: 0, ai: 0, dm: 0 };
  for (const p of list) {
    if (p.status !== "pending") continue;
    out.all++;
    out[p.source]++;
  }
  return out;
}

/** Group flat rows into proposals with their comments. */
export function withComments(rows: ProposalRow[], comments: ProposalCommentRow[], extra: { names?: Record<string, string>; sessions?: Record<string, number> } = {}): Proposal[] {
  return rows.map((p) => ({
    ...p,
    comments: comments.filter((c) => c.proposal_id === p.id).sort((a, b) => a.created_at.localeCompare(b.created_at)),
    targetName: p.target_id ? extra.names?.[p.target_id] : undefined,
    sessionNumber: p.session_id ? extra.sessions?.[p.session_id] : undefined,
  }));
}

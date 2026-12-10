// Prep step "NPC cards and the big moment": which NPCs to suggest first, and the lines drafted
// from what the DM fills in. Pure, so the ranking and the drafts can be tested.

import type { Rng } from "@/lib/dice";
import { fresh } from "@/features/create/generators";
import { BIG_MOMENT_TEMPLATES, NO_IF, OPENING_TEMPLATES, REPLY_TEMPLATES, WANT_LINES, YES_IF } from "@/features/create/tables";

export type NpcOption = {
  id: string;
  name: string;
  summary: string;
  want: string;
  yes: string;
  no: string;
  voice: string;
  /** Why it's suggested, newest signal first. Empty for NPCs that aren't suggested. */
  reasons: string[];
  score: number;
};

export type RankInput = {
  npcs: { id: string; name: string; summary: string; fields: Record<string, string> }[];
  /** Played sessions, newest first, with the NPC ids their log names. */
  recent: { number: number; ids: string[] }[];
  /** NPC ids mentioned in this or later sessions' prep. */
  planned: Set<string>;
  /** Story entries (threads, secrets, scenes…) by the NPC ids they link to. */
  plotLinks: Map<string, string[]>;
  /** How many links and log lines each NPC has across the campaign. */
  weight: Map<string, number>;
};

/**
 * Suggested NPCs first: who was in the last few sessions, who is in the DM's plans (prep and
 * story entries), and who plays a big part overall. The rest follow by name.
 */
export function rankNpcs({ npcs, recent, planned, plotLinks, weight }: RankInput): NpcOption[] {
  const rows = npcs.map((n) => {
    const reasons: string[] = [];
    let score = 0;
    const seen = recent.findIndex((s) => s.ids.includes(n.id));
    if (seen >= 0) {
      score += [6, 4, 2][seen] ?? 1;
      reasons.push(seen === 0 ? `In last session (${recent[0].number})` : `In session ${recent[seen].number}`);
    }
    const plots = plotLinks.get(n.id) ?? [];
    if (planned.has(n.id) || plots.length) {
      score += 4 + Math.min(plots.length, 3);
      reasons.push(plots.length ? `In your plans: ${plots.slice(0, 2).join(", ")}` : "In your prep");
    }
    const w = weight.get(n.id) ?? 0;
    if (w >= 3) {
      score += Math.min(w, 12) / 3;
      reasons.push(`Big part of the story (${w} mentions)`);
    }
    const f = n.fields;
    return {
      id: n.id,
      name: n.name,
      summary: n.summary,
      want: f.want ?? "",
      yes: f.yes ?? "",
      no: f.no ?? "",
      voice: [f.voice, f.like].filter(Boolean).join("; "),
      reasons,
      score,
    };
  });
  return rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export type CardDraft = { opening: string; replies: string; moment: string };
/** The templates a draft was picked from, so edits above refill them without a reroll. */
export type DraftPicks = { opening: string; replies: string[]; moment: string };

/** Short form of a want, for dropping into a line: "I just want my boat back." becomes "my boat back". */
export function wantPhrase(want: string) {
  const w = want.trim().replace(/^["“]|["”]$/g, "").replace(/[.!]+$/, "");
  return w.replace(/^(i (just )?(want|need)|they (want|need)|wants|needs)\s+/i, "") || "what I came for";
}

/** Fresh templates for an opening line, replies and the big moment. */
export function pickDraft(rng: Rng): DraftPicks {
  const replies = new Set<string>();
  while (replies.size < 3) replies.add(fresh(REPLY_TEMPLATES, rng));
  return { opening: fresh(OPENING_TEMPLATES, rng), replies: [...replies], moment: fresh(BIG_MOMENT_TEMPLATES, rng) };
}

const asIf = (s: string) => s.trim().replace(/^if\s+/i, "").replace(/^you\b/i, "they");

/** The drafted lines for this card: its want fills the templates, its yes and no lead the replies. */
export function fillDraft(card: { want: string; yes: string; no: string }, picks: DraftPicks): CardDraft {
  const want = wantPhrase(card.want);
  const fill = (t: string) => t.replaceAll("{want}", want);
  const replies = [
    card.no.trim() && `If ${asIf(card.no)}: "No. We're done here."`,
    card.yes.trim() && `If ${asIf(card.yes)}: "Now that's how you ask."`,
    ...picks.replies.map(fill),
  ].filter(Boolean);
  return { opening: fill(picks.opening), replies: replies.slice(0, 3).join("\n"), moment: fill(picks.moment) };
}

/** Random fills for the three "about them" fields. */
export const rollWant = (rng: Rng) => fresh(WANT_LINES, rng);
export const rollYes = (rng: Rng) => fresh(YES_IF, rng);
export const rollNo = (rng: Rng) => fresh(NO_IF, rng);

export type Card = { id: string; name: string; want: string; yes: string; no: string; voice: string } & CardDraft;

/** The checklist line the card becomes, in the step's template order. */
export function cardLine(c: Card) {
  const q = (s: string) => `"${s.trim().replace(/^["“]|["”]$/g, "")}"`;
  const parts = [
    `**NPC:** ${c.id ? `@[${c.name}](${c.id})` : c.name}`,
    c.want.trim() && `Wants: ${q(c.want)}`,
    c.yes.trim() && `Yes if: ${c.yes.trim()}`,
    c.no.trim() && `No if: ${c.no.trim()}`,
    c.voice.trim() && `Voice: ${c.voice.trim()}`,
    c.opening.trim() && `Opening line: ${q(c.opening)}`,
    ...c.replies.split("\n").map((r) => r.trim()).filter(Boolean),
    c.moment.trim() && `Big moment: ${q(c.moment)}`,
  ];
  return parts.filter(Boolean).join(" · ");
}

/**
 * A card saved onto a block (card #451, pick A): one "Who's here" line and its lines in "NPC lines".
 * A card for someone already on the block replaces their old lines, so saving twice never doubles up.
 */
export function cardOnBlock(c: Card, fields: { cast?: string; npc_lines?: string }): { cast: string; npc_lines: string } {
  const who = c.id ? `@[${c.name}](${c.id})` : c.name;
  const q = (s: string) => `"${s.trim().replace(/^["“]|["”]$/g, "")}"`;
  const about = [c.want.trim() && `wants ${q(c.want)}`, c.yes.trim() && `yes if ${c.yes.trim()}`, c.no.trim() && `no if ${c.no.trim()}`, c.voice.trim() && `sounds ${c.voice.trim()}`].filter(Boolean).join(" · ");
  const said = [
    c.opening.trim() && `${who}: ${q(c.opening)}`,
    ...c.replies.split("\n").map((r) => r.trim()).filter(Boolean).map((r) => `${who}: ${r}`),
    c.moment.trim() && `${who} (big moment): ${q(c.moment)}`,
  ].filter(Boolean) as string[];
  // Their own lines only: the line starts with them as the speaker ("Mara:", "@[Mara](id): …", or just them).
  // A line that only mentions them, or names several people, stays (Codex on #520).
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // A linked NPC is matched by id, so a namesake's lines stay; an unlinked one by name.
  const lead = [c.id ? `@\\[[^\\]]*\\]\\(${esc(c.id)}\\)` : `@\\[${esc(c.name)}\\]\\([^)]*\\)`, esc(c.name)].join("|");
  const own = new RegExp(`^(?:${lead})(?:\\s*\\(big moment\\))?\\s*(?::|$)`);
  const theirs = (line: string) => own.test(line.trim());
  const keep = (t?: string) => (t ?? "").split("\n").filter((l) => l.trim() && !theirs(l));
  return { cast: [...keep(fields.cast), about ? `${who}: ${about}` : who].join("\n"), npc_lines: [...keep(fields.npc_lines), ...said].join("\n") };
}

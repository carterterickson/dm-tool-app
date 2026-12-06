// Smart reminders (F-11.04). Pure, so it is unit-tested.
// Picks which notes the model sees: open threads, pending consequences and unrevealed
// secrets always go in; then old session logs and lore that match the next session's prep.

import { rank, type Passage } from "./retrieve";

const STORY = new Set(["thread", "consequence", "secret", "clue"]);
const CLOSED = new Set(["resolved", "dropped", "abandoned", "revealed", "found"]);

export type PoolEntity = { id: string; type: string; status: string };
export type PoolSession = { id: string; number: number };

/**
 * Passages for the relevance pass. Leaves out logs of this session and later ones,
 * and story entries that are already closed.
 */
export function reminderPool(
  passages: Passage[],
  ctx: { entities: PoolEntity[]; sessions: PoolSession[]; sessionNumber: number; focus: string },
  budgetChars = 30_000,
): Passage[] {
  const ent = new Map(ctx.entities.map((e) => [e.id, e]));
  const num = new Map(ctx.sessions.map((s) => [s.id, s.number]));
  const usable = passages.filter((p) => {
    if (p.kind !== "entity") return (num.get(p.sessionId ?? "") ?? Infinity) < ctx.sessionNumber;
    const e = ent.get(p.id);
    return !(e && STORY.has(e.type) && CLOSED.has(e.status));
  });
  const story = usable.filter((p) => p.kind === "entity" && STORY.has(ent.get(p.id)?.type ?? ""));
  const always: Passage[] = [];
  let used = 0;
  for (const p of story) {
    if (used + p.text.length > budgetChars / 2 || always.length >= 25) break;
    always.push(p);
    used += p.text.length;
  }
  const taken = new Set(always.map((p) => p.ref));
  // Old logs that mention an open thread or secret count too, not only ones that match the prep.
  const focus = `${ctx.focus} ${always.map((p) => p.label).join(" ")}`;
  const rest = rank(usable.filter((p) => !taken.has(p.ref)), focus, budgetChars - used, 40 - always.length);
  return [...always, ...rest];
}

export type ReminderSource = { kind: "entity" | "session" | "event"; id: string; label: string; href: string };

/** Where a citation opens: the lore entry, or the session log it came from. */
export function sourceHref(p: Passage, worldId: string, campaignId: string): string {
  return p.kind === "entity" ? `/w/${worldId}/lore/${p.id}` : `/w/${worldId}/c/${campaignId}/s/${p.sessionId}/log`;
}

/**
 * Which stored reminders show on a session's prep: open ones made for it, and ones
 * snoozed on an earlier session (snooze means "show me next time").
 */
export function visibleReminders<R extends { session_id: string | null; status: string }>(rows: R[], sessionId: string, earlier: Set<string>): R[] {
  return rows.filter((r) => (r.status === "open" && r.session_id === sessionId) || (r.status === "snoozed" && r.session_id !== sessionId && (!r.session_id || earlier.has(r.session_id))));
}

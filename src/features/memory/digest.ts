// "Previously" briefing and world digest (F-06.08). Pure, so it is unit-tested.
import type { DebriefEvent } from "./debrief";

export type DigestSession = { id: string; number: number; title: string; play_date: string | null; in_world_date: string; recap: string; debrief?: unknown };
export type DigestAppearance = { entity_id: string; session_id: string; role: string; note: string };
export type DigestEntity = { id: string; name: string; type: string; status: string };

const WEIGHT: Record<string, number> = { reveal: 0, moment: 1, improvised: 2, clue: 3, combat: 4, loot: 5, note: 6 };

/**
 * Last N played sessions: top events per session, who showed up, and the newest
 * in-world date. Events are ranked reveal > moment > improvised > clue > combat.
 */
export function buildDigest(input: {
  sessions: DigestSession[];
  events: (DebriefEvent & { session_id: string })[];
  appearances: DigestAppearance[];
  entities: DigestEntity[];
  range: number;
  perSession?: number;
}) {
  const per = input.perSession ?? 4;
  const byId = new Map(input.entities.map((e) => [e.id, e]));
  const chosen = [...input.sessions].sort((a, b) => b.number - a.number).slice(0, Math.max(1, input.range));
  const ids = new Set(chosen.map((s) => s.id));

  const sessions = chosen.map((s) => {
    const evs = input.events
      .filter((e) => e.session_id === s.id && e.kind in WEIGHT && e.text.trim())
      .sort((a, b) => WEIGHT[a.kind] - WEIGHT[b.kind] || a.created_at.localeCompare(b.created_at))
      .slice(0, per);
    const people = input.appearances
      .filter((a) => a.session_id === s.id)
      .flatMap((a) => {
        const e = byId.get(a.entity_id);
        return e ? [{ ...e, role: a.role, note: a.note }] : [];
      });
    return { ...s, top: evs, people };
  });

  // NPCs and places by how many of these sessions they showed up in.
  const counts = new Map<string, number>();
  for (const a of input.appearances) if (ids.has(a.session_id)) counts.set(a.entity_id, (counts.get(a.entity_id) ?? 0) + 1);
  const regulars = [...counts]
    .flatMap(([id, n]) => (byId.get(id) ? [{ ...byId.get(id)!, sessions: n }] : []))
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name))
    .slice(0, 12);

  const changed = input.entities.filter((e) => e.type === "npc" && ["dead", "missing"].includes(e.status) && counts.has(e.id));
  const currentDate = chosen.find((s) => s.in_world_date)?.in_world_date ?? "";
  return { sessions, regulars, changed, currentDate };
}

/** "First met" and "last seen" from appearance rows, ordered by session number (T-06.02.04). */
export function firstAndLast(rows: { role: string; session: { number: number } | null }[]) {
  const nums = rows.filter((r) => r.session).map((r) => r.session!.number);
  if (!nums.length) return null;
  const met = rows.filter((r) => r.session && ["met", "fought"].includes(r.role)).map((r) => r.session!.number);
  return { first: Math.min(...(met.length ? met : nums)), last: Math.max(...nums), count: new Set(nums).size };
}

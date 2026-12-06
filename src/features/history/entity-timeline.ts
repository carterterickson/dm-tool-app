// Per-entity timeline (T-02.06.04): what happened to one NPC, place or faction, in the world
// and at the table. Pure, so it is unit-tested.
import type { Calendar } from "@/features/worldbuilding/calendar";
import { formatDate } from "@/features/worldbuilding/calendar";
import { aboutEntity, buildTimeline, type TimelineEvent, type TimelineSession } from "@/features/worldbuilding/timeline";

export type Appearance = { role: string; note: string; session_id: string };
export type LogNote = { kind: string; text: string; session_id: string; created_at: string };

export type WorldItem = { id: string; kind: "event" | "session"; name: string; summary: string; status: string; when: string; campaignId?: string };
export type TableSession = { session: TimelineSession; roles: string[]; notes: { kind: string; text: string }[] };

/** Lower is stronger: a session where they were fought beats one where they were mentioned. */
const STRENGTH = ["revealed", "fought", "found", "advanced", "met", "visited", "mentioned"];

export function entityTimeline(
  cal: Calendar,
  entityId: string,
  input: { events: TimelineEvent[]; sessions: TimelineSession[]; appearances: Appearance[]; log: LogNote[]; fallbackYear?: number },
) {
  const seen = new Set([...input.appearances.map((a) => a.session_id), ...input.log.map((l) => l.session_id)]);
  const sessions = input.sessions.filter((s) => seen.has(s.id));
  const events = aboutEntity(input.events, entityId);
  const { items, undated } = buildTimeline(cal, events, sessions, input.fallbackYear);
  const world: WorldItem[] = items.map((i) => ({
    id: i.id,
    kind: i.kind,
    name: i.name,
    summary: i.summary,
    status: i.status,
    when: i.end ? `${formatDate(cal, i.start)} – ${formatDate(cal, i.end)}` : formatDate(cal, i.start),
    campaignId: i.campaignId,
  }));
  // Undated events still belong to this entry's story; undated sessions are on the table side.
  const undatedEvents = undated.filter((u) => u.kind === "event").map((u) => events.find((e) => e.id === u.id)!);

  const table: TableSession[] = sessions
    .map((s) => {
      const roles = [...new Set(input.appearances.filter((a) => a.session_id === s.id).map((a) => a.role))].sort((a, b) => STRENGTH.indexOf(a) - STRENGTH.indexOf(b));
      const notes = [
        ...input.appearances.filter((a) => a.session_id === s.id && a.note.trim()).map((a) => ({ kind: a.role, text: a.note.trim() })),
        ...input.log
          .filter((l) => l.session_id === s.id && l.text.trim())
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((l) => ({ kind: l.kind, text: l.text.trim() })),
      ];
      const unique = notes.filter((n, i) => notes.findIndex((m) => m.text === n.text) === i);
      return { session: s, roles, notes: unique };
    })
    .sort((a, b) => b.session.number - a.session.number);

  const nums = table.map((t) => t.session.number).sort((a, b) => a - b);
  const met = table.filter((t) => t.roles.some((r) => r === "met" || r === "fought")).map((t) => t.session.number);
  return {
    world,
    undatedEvents,
    table,
    summary: nums.length ? { sessions: nums, first: met.length ? Math.min(...met) : nums[0], firstWord: met.length ? "met" : "seen", last: nums.at(-1)! } : null,
  };
}

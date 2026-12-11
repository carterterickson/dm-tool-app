// Smart campaign Home (wayfinding choice 13, option A): which mode the DM is in, and what to
// show for prep. Pure, so it is unit-tested.
import type { Attendance, StoryRow } from "@/features/sessions/prep";
import { parseClock } from "@/features/lore/registry";
import { clockView, frontView, nextHook, storylineLanes, type SpotlightRow } from "@/features/story/living";

export type ModeSession = { id: string; number: number; title: string; status: string; play_date: string | null };
export type Mode =
  | { kind: "live"; session: ModeSession }
  | { kind: "game-day"; session: ModeSession }
  | { kind: "day-after"; session: ModeSession; next: ModeSession | null }
  | { kind: "prep"; session: ModeSession | null; daysAway: number | null; usual: string | null }
  | { kind: "plan"; usual: string | null };

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Whole days from `a` to `b`, both YYYY-MM-DD. */
export function daysBetween(a: string, b: string) {
  const t = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

export const weekdayOf = (d: string) => WEEKDAYS[new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay()];

/** The weekday most past sessions were played on, once at least two agree. */
export function usualWeekday(dates: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const d of dates) if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) counts.set(weekdayOf(d), (counts.get(weekdayOf(d)) ?? 0) + 1);
  const best = [...counts].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 2 ? best[0] : null;
}

/**
 * What the DM most likely needs today, from the play dates: running a live session, game day,
 * the day after (debrief), or prep for the next session. `today` is the DM's local date.
 */
export function homeMode(sessions: ModeSession[], today: string | null): Mode {
  const asc = [...sessions].sort((a, b) => a.number - b.number);
  const next = asc.find((s) => s.status !== "played") ?? null;
  const last = [...asc].reverse().find((s) => s.status === "played") ?? null;
  const usual = usualWeekday(asc.filter((s) => s.status === "played").map((s) => s.play_date));
  if (next?.status === "live") return { kind: "live", session: next };
  if (today && next?.play_date === today) return { kind: "game-day", session: next };
  if (today && last?.play_date) {
    const since = daysBetween(last.play_date, today);
    if (since >= 0 && since <= 1) return { kind: "day-after", session: last, next };
  }
  if (!next) return { kind: "plan", usual };
  const daysAway = today && next.play_date ? daysBetween(today, next.play_date) : null;
  return { kind: "prep", session: next, daysAway, usual };
}

/** "Saturday, Dec 12" from YYYY-MM-DD. */
export function friendlyDate(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
  return dt.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
}

export const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : n < 0 ? `${-n} days ago` : `in ${n} days`);

// What's next in the story ------------------------------------------------------------------

export type ArcNext = { id: string; name: string; now: string | null; next: string | null; done: number; total: number };

/** Ongoing arcs with the beat in play and the one after it. */
export function arcsInPlay(rows: StoryRow[], limit = 4): ArcNext[] {
  return storylineLanes(rows)
    .filter((l) => l.id && l.status === "active")
    .map((l) => {
      const i = l.beats.findIndex((b) => b.id === l.current);
      const after = l.beats.slice(i + 1).find((b) => b.status !== "done" && b.status !== "skipped");
      return { id: l.id, name: l.name, now: i >= 0 ? l.beats[i].name : null, next: after?.name ?? null, done: l.progress.done, total: l.progress.total };
    })
    .slice(0, limit);
}

// Character arcs, most important first --------------------------------------------------------

export type PcFocus = { id: string; name: string; goal: string | null; hook: string | null; reasons: string[]; score: number };

/**
 * PCs ranked by how much they need attention this prep: a missed spotlight first, then who was
 * away, then a hook already in play, then the least spotlight lately.
 */
export function rankPcs(pcs: StoryRow[], spot: SpotlightRow[], lastAttendance?: Attendance): PcFocus[] {
  const by = new Map(spot.map((s) => [s.pc.id, s]));
  const most = Math.max(0, ...spot.map((s) => s.total));
  return pcs
    .filter((p) => p.type === "pc" && !["retired", "dead"].includes(p.status))
    .map((p) => {
      const s = by.get(p.id);
      const hook = nextHook(p);
      const reasons: string[] = [];
      let score = 0;
      if (s?.needsMoment) {
        score += 8;
        reasons.push("needs a spotlight moment");
      }
      // Last session's attendance wins; the PC's own "absent" status is the fallback (as on the prep page).
      const mark = lastAttendance?.[p.id];
      if (mark === "absent" || (!lastAttendance && p.status === "absent")) {
        score += 4;
        reasons.push("was away last time");
      } else if (mark === "late") {
        score += 1;
        reasons.push("was late last time");
      }
      if (hook?.status === "in play") {
        score += 2;
        reasons.push("hook in play");
      }
      score += s ? (most - s.total) / Math.max(1, most) : 0;
      return { id: p.id, name: p.name, goal: p.fields.goals?.split("\n")[0]?.trim() || null, hook: hook?.text ?? null, reasons, score };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// World turn: what needs moving ---------------------------------------------------------------

export type WorldMove = { id: string; name: string; kind: "faction" | "front"; detail: string; filled: number; segments: number };

/** Active factions and fronts, the ones closest to their goal first. */
export function worldToMove(rows: StoryRow[], limit = 5): WorldMove[] {
  const clocks = rows.filter((r) => r.type === "clock").map(clockView);
  const byId = new Map(clocks.map((c) => [c.id, c]));
  const out: WorldMove[] = [];
  for (const f of rows.filter((r) => r.type === "faction" && r.status !== "destroyed")) {
    const c = byId.get(f.fields.goal_clock ?? "") ?? clocks.find((k) => k.fields.owner === f.id && !k.full);
    const plan = parseClock(f.fields.progress ?? "");
    out.push({
      id: f.id,
      name: f.name,
      kind: "faction",
      detail: c ? `${c.name}: ${c.filled} of ${c.segments}` : f.fields.goal ? `Wants: ${f.fields.goal}` : "No goal set",
      filled: c?.filled ?? plan?.filled ?? 0,
      segments: c?.segments ?? plan?.total ?? 0,
    });
  }
  for (const f of rows.filter((r) => r.type === "front" && !["defeated", "doom"].includes(r.status)).map(frontView)) {
    const c = byId.get(f.fields.clock ?? "");
    out.push({
      id: f.id,
      name: f.name,
      kind: "front",
      detail: f.next ? `Next warning sign: ${f.next}` : c ? `${c.name}: ${c.filled} of ${c.segments}` : f.fields.impulse ? `Impulse: ${f.fields.impulse}` : "No warning signs yet",
      filled: c?.filled ?? f.done,
      segments: c?.segments ?? f.portents.length,
    });
  }
  const frac = (m: WorldMove) => (m.segments ? m.filled / m.segments : 0);
  return out.sort((a, b) => frac(b) - frac(a) || a.name.localeCompare(b.name)).slice(0, limit);
}

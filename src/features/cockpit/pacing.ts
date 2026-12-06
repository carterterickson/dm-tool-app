// Session timer and pacing (F-05.10). Pure, so it is unit-tested.

export type Nudge = { kind: "end" | "over" | "break"; text: string };

const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`);

/**
 * The planned end as a timestamp near `now`: that clock time today, moved to tomorrow when it is more
 * than 6 hours behind (a late night), or to yesterday when it is more than 18 hours ahead.
 */
export function endAt(plannedEnd: number, now: Date) {
  const end = new Date(now);
  end.setHours(Math.floor(plannedEnd / 60), plannedEnd % 60, 0, 0);
  const diff = (end.getTime() - now.getTime()) / 3600000;
  if (diff < -6) end.setDate(end.getDate() + 1);
  else if (diff > 18) end.setDate(end.getDate() - 1);
  return end;
}

/**
 * Countdown to the planned end plus at most one nudge: a cliffhanger nudge 30 minutes out, "over time"
 * after the end, else a break reminder every `breakEvery` minutes since the start or the last break.
 */
export function pacing(input: { now: Date; startedAt: Date | null; plannedEnd?: number; breakEvery?: number; lastBreak?: Date | null }) {
  const end = input.plannedEnd === undefined ? null : endAt(input.plannedEnd, input.now);
  const left = end ? Math.ceil((end.getTime() - input.now.getTime()) / 60000) : null;
  const label = left === null ? null : left >= 0 ? `${hm(left)} left` : `${hm(-left)} over`;
  let nudge: Nudge | null = null;
  if (left !== null && left < 0) nudge = { kind: "over", text: `Past the planned end by ${hm(-left)}. Find a stopping point.` };
  else if (left !== null && left <= 30) nudge = { kind: "end", text: `${hm(left)} left. Steer toward a cliffhanger.` };
  else if (input.startedAt && input.breakEvery) {
    const since = Math.floor((input.now.getTime() - (input.lastBreak ?? input.startedAt).getTime()) / 60000);
    if (since >= input.breakEvery) nudge = { kind: "break", text: `${hm(since)} without a break. Time for five minutes?` };
  }
  return { left, label, nudge };
}

/** Minutes since 1970, the unit a pause is saved in. */
export const epochMinutes = (d: Date) => Math.floor(d.getTime() / 60000);

/**
 * Real minutes played since the start, leaving out time spent paused (Carter, #140).
 * `pausedAt` is set while paused, so the count stops there.
 */
export function playedMinutes(input: { now: Date; startedAt: Date | null; pausedAt?: number; pausedMinutes?: number }) {
  if (!input.startedAt) return null;
  const until = input.pausedAt !== undefined ? input.pausedAt : epochMinutes(input.now);
  return Math.max(0, until - epochMinutes(input.startedAt) - (input.pausedMinutes ?? 0));
}

/** "1h 05m" for minutes. */
export const hoursMinutes = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;

/** "21:30" ⇄ minutes after midnight. */
export const toClock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export function fromClock(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

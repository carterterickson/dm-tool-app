import { advance, formatDate, holidaysOn, moonPhase, PHASE_ICONS, parseDate, readCalendar, season, toDay, weekday, type Step } from "@/features/worldbuilding/calendar";

export type DateSession = { id: string; number: number; status: string; in_world_date: string | null };

/**
 * A campaign's current in-world date (T-02.07.04), with no extra column: the session being played
 * (live, else the first not yet played, else the latest) carries it. Its own date wins; otherwise the
 * latest earlier session's date carries forward; otherwise the world calendar's "today".
 */
export function campaignDate(sessions: DateSession[], calendarToday = "") {
  const list = [...sessions].sort((a, b) => a.number - b.number);
  const target = list.find((s) => s.status === "live") ?? list.find((s) => s.status !== "played") ?? list.at(-1) ?? null;
  const upTo = target ? list.filter((s) => s.number <= target.number) : [];
  const dated = [...upTo].reverse().find((s) => s.in_world_date?.trim());
  return { text: dated?.in_world_date?.trim() || calendarToday.trim(), session: target };
}

/**
 * Later unplayed sessions still holding the old date, usually copied in when they were created.
 * They move with the clock so the date doesn't jump back once the current session is played.
 */
export function staleCopies(sessions: DateSession[], target: DateSession, oldText: string) {
  const old = oldText.trim();
  return sessions.filter((s) => s.number > target.number && s.status !== "played" && (s.in_world_date ?? "").trim() === old && old !== "").map((s) => s.id);
}

export type DateView = { text: string; weekday: string | null; season: string | null; holidays: string[]; moons: string[] };

/** Weekday, season, holidays and moon icons for a date text, when a calendar can read it. */
export function describeDate(calendarFields: Record<string, string> | null, text: string): DateView {
  const base: DateView = { text, weekday: null, season: null, holidays: [], moons: [] };
  if (!calendarFields || !text) return base;
  const cal = readCalendar(calendarFields);
  const d = parseDate(cal, text);
  if (!d) return base;
  const n = toDay(cal, d);
  return {
    text: formatDate(cal, d),
    weekday: cal.weekdays.length ? weekday(cal, n) : null,
    season: season(cal, d),
    holidays: holidaysOn(cal, d),
    moons: cal.moons.map((m) => `${PHASE_ICONS[moonPhase(m, n)]} ${m.name}`),
  };
}

/** Moves a date text by a step on a calendar. Returns null when the text can't be read. */
export function advanceText(calendarFields: Record<string, string>, text: string, step: Step) {
  const cal = readCalendar(calendarFields);
  const d = parseDate(cal, text);
  return d ? formatDate(cal, advance(cal, d, step)) : null;
}

export const stepLabel = ({ amount, unit }: Step) => `${amount} ${amount === 1 ? unit.replace(/s$/, "") : unit}`;

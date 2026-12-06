import Link from "next/link";
import { CalendarSetup, AdvanceTime } from "../calendar-tools";
import { advance, era, formatDate, monthGrid, moonPhase, parseDate, PHASE_ICONS, PHASES, readCalendar, season, toDay, type CDate } from "../calendar";
import { buildTimeline, type TimelineSession } from "../timeline";
import { EntityName, type WbRow } from "../ui";

/** Month view with today, moons, holidays, sessions and events (T-02.07.03). */
export function CalendarView({ worldId, rows, sessions, month, base, preview }: { worldId: string; rows: WbRow[]; sessions: TimelineSession[]; month?: string; base: string; preview?: boolean }) {
  const calRow = rows.find((r) => r.type === "calendar");
  if (!calRow) return <CalendarSetup worldId={worldId} preview={preview} />;
  const cal = readCalendar(calRow.fields);
  const today = parseDate(cal, calRow.fields.today) ?? { year: 1, month: 0, day: 1 };
  const shownM = month?.match(/^(-?\d+)-(\d+)$/);
  const shown: CDate = shownM && cal.months[Number(shownM[2]) - 1] ? { year: Number(shownM[1]), month: Number(shownM[2]) - 1, day: 1 } : { ...today, day: 1 };
  const prev = advance(cal, shown, { amount: -1, unit: "months" });
  const next = advance(cal, shown, { amount: 1, unit: "months" });
  const href = (d: CDate) => `${base}?m=${d.year}-${d.month + 1}`;
  const { items } = buildTimeline(cal, rows.filter((r) => r.type === "event"), sessions, today.year);
  const onDay = new Map<number, typeof items>();
  for (const it of items) onDay.set(it.day, [...(onDay.get(it.day) ?? []), it]);
  const todayN = toDay(cal, today);
  const grid = monthGrid(cal, shown.year, shown.month);
  const e = era(cal, today.year);
  // Next three holidays from today (T-02.07.05).
  const upcoming: { name: string; date: CDate; inDays: number }[] = [];
  for (let i = 0; i < 2 && upcoming.length < 3; i++) {
    for (const h of [...cal.holidays].sort((a, b) => a.month - b.month || a.day - b.day)) {
      const d = { year: today.year + i, month: h.month, day: h.day };
      const n = toDay(cal, d);
      if (n >= todayN && upcoming.length < 3) upcoming.push({ name: h.name, date: d, inDays: n - todayN });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-muted uppercase">Today</p>
            <p className="text-2xl font-semibold tracking-tight">{formatDate(cal, today, true)}</p>
            <p className="text-sm text-muted">
              {[season(cal, today), e?.name, ...cal.moons.map((m) => `${m.name}: ${PHASES[moonPhase(m, todayN)].toLowerCase()}`)].filter(Boolean).join(" · ")}
            </p>
          </div>
          <EntityName worldId={worldId} row={calRow} className="text-sm" />
        </div>
        <AdvanceTime worldId={worldId} calendarId={calRow.id} preview={preview} />
        {upcoming.length > 0 && (
          <p className="text-sm">
            <span className="text-muted">Coming up: </span>
            {upcoming.map((u, i) => (
              <span key={u.name + u.date.year}>
                {i > 0 && " · "}
                <span className="font-medium">{u.name}</span> <span className="text-muted">{u.inDays === 0 ? "today" : `in ${u.inDays} day${u.inDays > 1 ? "s" : ""}`}</span>
              </span>
            ))}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2" aria-label={`${cal.months[shown.month].name} ${shown.year}`}>
        <div className="flex items-center justify-between gap-2">
          <Link href={href(prev)} className={`rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-2`} aria-label="Previous month">
            ← {cal.months[prev.month].name}
          </Link>
          <h2 className="text-lg font-semibold">
            {cal.months[shown.month].name} {shown.year}
          </h2>
          <Link href={href(next)} className={`rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-2`} aria-label="Next month">
            {cal.months[next.month].name} →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[20rem] table-fixed border-collapse text-sm">
            <thead>
              <tr>
                {cal.weekdays.map((w) => (
                  <th key={w} className="truncate px-1 py-1 text-center text-xs font-normal text-muted" title={w}>
                    {w.slice(0, 3)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.map((row, i) => (
                <tr key={i}>
                  {Array.from({ length: cal.weekdays.length }, (_, j) => {
                    const c = row[j];
                    if (!c) return <td key={j} className="border border-border/60 bg-surface-2/40" />;
                    const isToday = c.n === todayN;
                    const here = onDay.get(c.n) ?? [];
                    const moon = c.moons.find((m) => m.event);
                    return (
                      <td key={j} className={`h-16 border border-border/60 p-1 align-top sm:h-20 ${isToday ? "bg-accent-soft" : "bg-surface"}`} aria-current={isToday ? "date" : undefined}>
                        <div className="flex items-start justify-between gap-1">
                          <span className={`text-xs ${isToday ? "font-bold" : "text-muted"}`}>{c.day}</span>
                          {moon && (
                            <span className="text-xs text-muted" title={`${moon.name}: ${moon.event} moon`}>
                              {PHASE_ICONS[moon.event === "new" ? 0 : 4]}
                            </span>
                          )}
                        </div>
                        {c.holidays.map((h) => (
                          <p key={h} className="truncate text-[11px] font-medium text-dm-only" title={h}>
                            {h}
                          </p>
                        ))}
                        {here.slice(0, 2).map((it) => (
                          <p key={it.id} className={`truncate text-[11px] ${it.kind === "session" ? "text-pc" : ""}`} title={it.name}>
                            {it.kind === "session" ? "▸ " : "• "}
                            {it.name}
                          </p>
                        ))}
                        {here.length > 2 && <p className="text-[11px] text-muted">+{here.length - 2}</p>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="flex flex-wrap gap-3 text-xs text-muted">
          <span>
            <span className="text-pc">▸</span> session
          </span>
          <span>• event</span>
          <span className="text-dm-only">holiday</span>
          <span>{PHASE_ICONS[0]} new moon · {PHASE_ICONS[4]} full moon</span>
          {shown.year !== today.year || shown.month !== today.month ? (
            <Link href={href({ ...today, day: 1 })} className="text-accent underline">
              Back to today
            </Link>
          ) : null}
        </p>
      </section>
      {cal.months.length > 0 && (
        <p className="text-sm text-muted">
          {cal.months.length} months · {cal.weekdays.length}-day weeks · year {today.year} has {toDay(cal, { year: today.year + 1, month: 0, day: 1 }) - toDay(cal, { year: today.year, month: 0, day: 1 })} days
          {cal.leap && " · leap years"}
        </p>
      )}
    </div>
  );
}

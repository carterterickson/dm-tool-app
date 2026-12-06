// Custom calendar engine (F-02.07). Pure, so it is unit-tested.
// Dates are counted as a day number: year 1, month 1, day 1 = day 0. Years before 1 work too.

export type Month = { name: string; days: number };
export type Moon = { name: string; cycle: number; offset: number };
export type Season = { name: string; month: number; day: number };
export type Holiday = { name: string; month: number; day: number };
export type Era = { name: string; from: number; to: number | null };
export type Leap = { every: number; month: number; days: number };

export type Calendar = {
  months: Month[];
  weekdays: string[];
  moons: Moon[];
  seasons: Season[];
  holidays: Holiday[];
  eras: Era[];
  leap: Leap | null;
  /** Weekday index of year 1, day 1. */
  firstWeekday: number;
};

export type CDate = { year: number; month: number; day: number };

/** Original presets (T-02.07.02). Names are generic on purpose. */
export const PRESETS: Record<string, { label: string; fields: Record<string, string> }> = {
  gregorian: {
    label: "Earth-style (12 months, leap years)",
    fields: {
      months: "January 31\nFebruary 28\nMarch 31\nApril 30\nMay 31\nJune 30\nJuly 31\nAugust 31\nSeptember 30\nOctober 31\nNovember 30\nDecember 31",
      weekdays: "Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday",
      leap: "every 4 years, February +1",
      moons: "Moon 29.5",
      seasons: "Spring = March 20\nSummer = June 21\nAutumn = September 22\nWinter = December 21",
    },
  },
  twelve: {
    label: "12 months of 30 days, 10-day weeks",
    fields: {
      months: "Deepfrost 30\nThaw 30\nSeedtime 30\nRainmoot 30\nBloom 30\nHighsun 30\nGoldfield 30\nHarvest 30\nLeaffall 30\nMistmoot 30\nDarkening 30\nYearsend 30",
      weekdays: "First, Second, Third, Fourth, Fifth, Sixth, Seventh, Eighth, Ninth, Tenth",
      moons: "Pale Moon 30",
      seasons: "Spring = Seedtime 1\nSummer = Highsun 1\nAutumn = Leaffall 1\nWinter = Darkening 1",
      holidays: "Midwinter = Deepfrost 15\nGreengrass = Bloom 1\nMidsummer = Highsun 15\nHighharvest = Harvest 30",
    },
  },
  ten: {
    label: "10 months of 36 days, 6-day weeks",
    fields: {
      months: "Ash 36\nEmber 36\nKindle 36\nFlame 36\nBlaze 36\nGlow 36\nSmoke 36\nCinder 36\nDusk 36\nCold 36",
      weekdays: "Moonday, Fireday, Waterday, Earthday, Windday, Restday",
      moons: "Red Moon 24\nBlue Moon 36 offset 9",
      seasons: "Warm = Kindle 1\nCold = Cinder 1",
    },
  },
};

const lines = (t: string | undefined) =>
  (t ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•\s]+/, "").trim())
    .filter(Boolean);

function monthIndex(months: Month[], token: string): number {
  const t = token.trim().toLowerCase();
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= months.length) return n - 1;
  const exact = months.findIndex((m) => m.name.toLowerCase() === t);
  if (exact >= 0) return exact;
  return t.length >= 3 ? months.findIndex((m) => m.name.toLowerCase().startsWith(t)) : -1;
}

/** "Name = Month Day" or "Name = M/D" → month index and day. */
function monthDay(months: Month[], text: string): { month: number; day: number } | null {
  const slash = text.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
  if (slash) {
    const month = Number(slash[1]) - 1;
    return months[month] ? { month, day: Number(slash[2]) } : null;
  }
  const a = text.match(/^(.+?)\s+(\d{1,3})$/);
  const b = text.match(/^(\d{1,3})\s+(.+)$/);
  const [name, day] = a ? [a[1], a[2]] : b ? [b[2], b[1]] : ["", ""];
  const month = monthIndex(months, name);
  return month >= 0 ? { month, day: Number(day) } : null;
}

/** Reads a calendar entity's fields. Missing pieces fall back to a 12×30 calendar. */
export function readCalendar(fields: Record<string, string>): Calendar {
  let months = lines(fields.months)
    .map((l) => l.match(/^(.+?)\s*[:=]?\s*(\d{1,3})$/))
    .filter((m): m is RegExpMatchArray => !!m && Number(m[2]) > 0)
    .map((m) => ({ name: m[1].trim(), days: Math.min(400, Number(m[2])) }));
  if (!months.length) months = readCalendar(PRESETS.twelve.fields).months;
  const weekdays = (fields.weekdays ?? "")
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const moons = lines(fields.moons).flatMap((l) => {
    const m = l.match(/^(.+?)\s+([\d.]+)(?:\s+offset\s+(-?\d+))?$/i);
    return m && Number(m[2]) > 0 ? [{ name: m[1].trim(), cycle: Number(m[2]), offset: Number(m[3] ?? 0) }] : [];
  });
  const named = (t: string | undefined) =>
    lines(t).flatMap((l) => {
      const [name, when] = l.split(/\s*=\s*/);
      const md = when ? monthDay(months, when) : null;
      return md && name ? [{ name: name.trim(), ...md }] : [];
    });
  const eras = lines(fields.eras).flatMap((l) => {
    const m = l.match(/^(.+?)\s*=\s*(-?\d+)\s*(?:-|–|to)\s*(-?\d+)?\s*$/i);
    return m ? [{ name: m[1].trim(), from: Number(m[2]), to: m[3] ? Number(m[3]) : null }] : [];
  });
  let leap: Leap | null = null;
  const lm = (fields.leap ?? "").match(/every\s+(\d+)\s+years?,?\s*(.+?)\s*\+\s*(\d+)/i);
  if (lm) {
    const month = monthIndex(months, lm[2]);
    if (month >= 0 && Number(lm[1]) > 0) leap = { every: Number(lm[1]), month, days: Number(lm[3]) };
  }
  return {
    months,
    weekdays: weekdays.length ? weekdays : ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"],
    moons,
    seasons: named(fields.seasons),
    holidays: named(fields.holidays),
    eras,
    leap,
    firstWeekday: 0,
  };
}

export const isLeap = (cal: Calendar, year: number) => !!cal.leap && ((year % cal.leap.every) + cal.leap.every) % cal.leap.every === 0;

export function monthLength(cal: Calendar, year: number, month: number) {
  return cal.months[month].days + (isLeap(cal, year) && cal.leap!.month === month ? cal.leap!.days : 0);
}

export function yearLength(cal: Calendar, year: number) {
  return cal.months.reduce((a, m) => a + m.days, 0) + (isLeap(cal, year) ? cal.leap!.days : 0);
}

/** Days from year 1 to the start of `year` (negative for earlier years). */
function yearStart(cal: Calendar, year: number): number {
  const base = cal.months.reduce((a, m) => a + m.days, 0);
  const every = cal.leap?.every ?? 0;
  const extra = cal.leap?.days ?? 0;
  if (year >= 1) return (year - 1) * base + (every ? Math.floor((year - 1) / every) * extra : 0);
  // Years year..0, with year 0 counting as a leap year.
  return -((1 - year) * base + (every ? (Math.floor(-year / every) + 1) * extra : 0));
}

export function toDay(cal: Calendar, d: CDate): number {
  let n = yearStart(cal, d.year);
  for (let m = 0; m < d.month; m++) n += monthLength(cal, d.year, m);
  return n + d.day - 1;
}

export function fromDay(cal: Calendar, n: number): CDate {
  const base = yearLength(cal, 2) || 1;
  let year = 1 + Math.floor(n / base);
  while (yearStart(cal, year) > n) year--;
  while (yearStart(cal, year + 1) <= n) year++;
  let rest = n - yearStart(cal, year);
  let month = 0;
  while (month < cal.months.length - 1 && rest >= monthLength(cal, year, month)) {
    rest -= monthLength(cal, year, month);
    month++;
  }
  return { year, month, day: rest + 1 };
}

export function weekday(cal: Calendar, n: number): string {
  const w = cal.weekdays.length;
  return cal.weekdays[(((n + cal.firstWeekday) % w) + w) % w];
}

export const PHASES = ["New", "Waxing crescent", "First quarter", "Waxing gibbous", "Full", "Waning gibbous", "Last quarter", "Waning crescent"];
export const PHASE_ICONS = ["●", "☽", "◐", "◑", "○", "◒", "◓", "☾"];

/** Phase index 0–7 (0 = new, 4 = full). */
export function moonPhase(moon: Moon, n: number): number {
  const age = ((((n - moon.offset) % moon.cycle) + moon.cycle) % moon.cycle) / moon.cycle;
  return Math.floor(age * 8 + 0.5) % 8;
}

export function season(cal: Calendar, d: CDate): string | null {
  if (!cal.seasons.length) return null;
  const key = (m: number, day: number) => m * 1000 + day;
  const sorted = [...cal.seasons].sort((a, b) => key(a.month, a.day) - key(b.month, b.day));
  const now = key(d.month, d.day);
  const current = [...sorted].reverse().find((s) => key(s.month, s.day) <= now);
  return (current ?? sorted[sorted.length - 1]).name;
}

export function holidaysOn(cal: Calendar, d: CDate): string[] {
  return cal.holidays.filter((h) => h.month === d.month && h.day === d.day).map((h) => h.name);
}

export function era(cal: Calendar, year: number): Era | null {
  return cal.eras.find((e) => year >= e.from && (e.to === null || year <= e.to)) ?? null;
}

/**
 * Reads "12 Deepfrost 1203", "Deepfrost 12, 1203", "1203-1-12" or "Deepfrost 1203" (day 1).
 * A missing year uses `fallbackYear`. Returns null for anything else.
 */
export function parseDate(cal: Calendar, text: string | undefined, fallbackYear?: number): CDate | null {
  const t = (text ?? "").replace(/(\d)(st|nd|rd|th)\b/gi, "$1").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const valid = (year: number, month: number, day: number) =>
    month >= 0 && month < cal.months.length && day >= 1 && day <= monthLength(cal, year, month) ? { year, month, day } : null;
  const iso = t.match(/^(-?\d{1,6})-(\d{1,2})-(\d{1,3})$/);
  if (iso) return valid(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const tokens = t.split(" ");
  const yearTok = tokens.length >= 2 && /^-?\d{1,6}$/.test(tokens.at(-1)!) ? tokens.pop()! : null;
  const year = yearTok !== null ? Number(yearTok) : fallbackYear;
  if (year === undefined) return null;
  const words = tokens.join(" ");
  const dm = words.match(/^(\d{1,3}) (.+)$/);
  const md = words.match(/^(.+?) (\d{1,3})$/);
  if (dm) return valid(year, monthIndex(cal.months, dm[2]), Number(dm[1]));
  if (md) return valid(year, monthIndex(cal.months, md[1]), Number(md[2]));
  const mOnly = monthIndex(cal.months, words);
  return mOnly >= 0 ? valid(year, mOnly, 1) : null;
}

export function formatDate(cal: Calendar, d: CDate, withWeekday = false): string {
  const s = `${d.day} ${cal.months[d.month]?.name ?? "?"} ${d.year}`;
  return withWeekday ? `${weekday(cal, toDay(cal, d))}, ${s}` : s;
}

export type Step = { amount: number; unit: "hours" | "days" | "weeks" | "months" | "years" };

/** Moves a date (T-02.07.04). Hours round up to whole days; months keep the day where it fits. */
export function advance(cal: Calendar, d: CDate, step: Step): CDate {
  const { amount, unit } = step;
  if (unit === "hours") return fromDay(cal, toDay(cal, d) + Math.floor(amount / 24));
  if (unit === "days") return fromDay(cal, toDay(cal, d) + amount);
  if (unit === "weeks") return fromDay(cal, toDay(cal, d) + amount * cal.weekdays.length);
  const total = unit === "years" ? d.year * cal.months.length + d.month + amount * cal.months.length : d.year * cal.months.length + d.month + amount;
  const year = Math.floor(total / cal.months.length);
  const month = total - year * cal.months.length;
  return { year, month, day: Math.min(d.day, monthLength(cal, year, month)) };
}

/** "new" on the day a cycle starts, "full" on the day that holds its midpoint, else null. */
export function moonEvent(moon: Moon, n: number): "new" | "full" | null {
  const age = (((n - moon.offset) % moon.cycle) + moon.cycle) % moon.cycle;
  if (age < 1) return "new";
  const half = moon.cycle / 2;
  return age <= half && age + 1 > half ? "full" : null;
}

export type MonthCell = { day: number; n: number; weekday: string; holidays: string[]; moons: { name: string; phase: number; event: "new" | "full" | null }[] };

/** Rows of weeks for a month view (T-02.07.03). Leading blanks are null. */
export function monthGrid(cal: Calendar, year: number, month: number): (MonthCell | null)[][] {
  const len = monthLength(cal, year, month);
  const start = toDay(cal, { year, month, day: 1 });
  const w = cal.weekdays.length;
  const lead = (((start + cal.firstWeekday) % w) + w) % w;
  const cells: (MonthCell | null)[] = Array(lead).fill(null);
  for (let day = 1; day <= len; day++) {
    const n = start + day - 1;
    cells.push({
      day,
      n,
      weekday: weekday(cal, n),
      holidays: holidaysOn(cal, { year, month, day }),
      moons: cal.moons.map((m) => ({ name: m.name, phase: moonPhase(m, n), event: moonEvent(m, n) })),
    });
  }
  const rows: (MonthCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += w) rows.push(cells.slice(i, i + w));
  return rows;
}

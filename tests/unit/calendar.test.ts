import { describe, expect, it } from "vitest";
import {
  advance, era, moonEvent, formatDate, fromDay, holidaysOn, isLeap, monthGrid, moonPhase, parseDate, PRESETS, readCalendar, season, toDay, weekday, yearLength,
} from "@/features/worldbuilding/calendar";

const greg = readCalendar({ ...PRESETS.gregorian.fields, eras: "Old Age = -500 - 0\nNew Age = 1 -" });
const twelve = readCalendar(PRESETS.twelve.fields);

describe("calendar engine", () => {
  it("reads presets", () => {
    expect(greg.months).toHaveLength(12);
    expect(greg.leap).toEqual({ every: 4, month: 1, days: 1 });
    expect(twelve.weekdays).toHaveLength(10);
    expect(twelve.holidays[0]).toEqual({ name: "Midwinter", month: 0, day: 15 });
    expect(yearLength(greg, 2024)).toBe(366);
    expect(yearLength(greg, 2023)).toBe(365);
    expect(isLeap(greg, 0)).toBe(true);
  });

  it("round-trips day numbers across leap years and before year 1", () => {
    for (const n of [-800, -366, -1, 0, 1, 59, 365, 1460, 1461, 100000]) {
      expect(toDay(greg, fromDay(greg, n))).toBe(n);
    }
    expect(fromDay(greg, 0)).toEqual({ year: 1, month: 0, day: 1 });
    expect(fromDay(greg, -1)).toEqual({ year: 0, month: 11, day: 31 });
    expect(toDay(greg, { year: 4, month: 2, day: 1 }) - toDay(greg, { year: 4, month: 1, day: 1 })).toBe(29);
  });

  it("parses and formats several date styles", () => {
    expect(parseDate(twelve, "12 Deepfrost 1203")).toEqual({ year: 1203, month: 0, day: 12 });
    expect(parseDate(twelve, "Harvest 3rd, 1203")).toEqual({ year: 1203, month: 7, day: 3 });
    expect(parseDate(twelve, "1203-2-5")).toEqual({ year: 1203, month: 1, day: 5 });
    expect(parseDate(twelve, "Bloom 1203")).toEqual({ year: 1203, month: 4, day: 1 });
    expect(parseDate(twelve, "12 Thaw", 900)).toEqual({ year: 900, month: 1, day: 12 });
    expect(parseDate(twelve, "31 Thaw 900")).toBeNull();
    expect(parseDate(twelve, "someday")).toBeNull();
    expect(formatDate(twelve, { year: 1203, month: 0, day: 12 })).toBe("12 Deepfrost 1203");
  });

  it("advances by hours, days, weeks, months and years", () => {
    const d = { year: 1203, month: 11, day: 30 };
    expect(advance(twelve, d, { amount: 1, unit: "days" })).toEqual({ year: 1204, month: 0, day: 1 });
    expect(advance(twelve, d, { amount: 47, unit: "hours" })).toEqual({ year: 1204, month: 0, day: 1 });
    expect(advance(twelve, d, { amount: 1, unit: "weeks" })).toEqual({ year: 1204, month: 0, day: 10 });
    expect(advance(twelve, d, { amount: 2, unit: "months" })).toEqual({ year: 1204, month: 1, day: 30 });
    expect(advance(greg, { year: 2023, month: 0, day: 31 }, { amount: 1, unit: "months" })).toEqual({ year: 2023, month: 1, day: 28 });
    expect(advance(twelve, d, { amount: -1, unit: "years" })).toEqual({ year: 1202, month: 11, day: 30 });
  });

  it("knows weekdays, moons, seasons, holidays and eras", () => {
    const n = toDay(twelve, { year: 1, month: 0, day: 11 });
    expect(weekday(twelve, n)).toBe("First");
    const moon = twelve.moons[0];
    expect(moonPhase(moon, 0)).toBe(0);
    expect(moonPhase(moon, 15)).toBe(4);
    const days = Array.from({ length: 60 }, (_, i) => moonEvent(moon, i)).filter(Boolean);
    expect(days).toEqual(["new", "full", "new", "full"]);
    expect(season(twelve, { year: 1, month: 0, day: 1 })).toBe("Winter");
    expect(season(twelve, { year: 1, month: 5, day: 2 })).toBe("Summer");
    expect(holidaysOn(twelve, { year: 5, month: 5, day: 15 })).toEqual(["Midsummer"]);
    expect(era(greg, -20)?.name).toBe("Old Age");
    expect(era(greg, 2000)?.name).toBe("New Age");
  });

  it("builds a month grid with leading blanks", () => {
    const rows = monthGrid(twelve, 1, 1);
    expect(rows.flat().filter(Boolean)).toHaveLength(30);
    expect(rows.every((r) => r.length <= 10)).toBe(true);
  });
});

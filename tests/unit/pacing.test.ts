import { describe, expect, it } from "vitest";
import { endAt, fromClock, pacing, playedMinutes, toClock } from "@/features/cockpit/pacing";

const at = (h: number, m = 0) => new Date(2026, 11, 2, h, m);

describe("session pacing", () => {
  it("counts down to the planned end, rolling past midnight", () => {
    expect(endAt(22 * 60, at(19)).getHours()).toBe(22);
    expect(endAt(60, at(19)).getDate()).toBe(3);
    expect(endAt(23 * 60, at(0, 30)).getDate()).toBe(1);
    expect(pacing({ now: at(20, 40), startedAt: at(19), plannedEnd: 22 * 60 }).label).toBe("1h 20m left");
  });
  it("nudges for a cliffhanger, then over time", () => {
    expect(pacing({ now: at(21, 35), startedAt: at(19), plannedEnd: 22 * 60 }).nudge).toEqual({ kind: "end", text: "25m left. Steer toward a cliffhanger." });
    expect(pacing({ now: at(22, 10), startedAt: at(19), plannedEnd: 22 * 60 }).nudge?.kind).toBe("over");
  });
  it("reminds about breaks from the start or the last break", () => {
    expect(pacing({ now: at(20, 31), startedAt: at(19), breakEvery: 90 }).nudge?.kind).toBe("break");
    expect(pacing({ now: at(20, 31), startedAt: at(19), breakEvery: 90, lastBreak: at(20) }).nudge).toBeNull();
    expect(pacing({ now: at(20, 31), startedAt: at(19), breakEvery: 0 }).nudge).toBeNull();
    expect(pacing({ now: at(20), startedAt: null }).label).toBeNull();
  });
  it("reads and writes clock text", () => {
    expect(fromClock("21:30")).toBe(1290);
    expect(fromClock("25:00")).toBeNull();
    expect(toClock(1290)).toBe("21:30");
  });
});

describe("time played with pauses (#140)", () => {
  const m = (h: number, min = 0) => Math.floor(at(h, min).getTime() / 60000);
  it("counts real minutes since the start", () => {
    expect(playedMinutes({ now: at(20, 15), startedAt: at(19) })).toBe(75);
    expect(playedMinutes({ now: at(20), startedAt: null })).toBeNull();
  });
  it("stops while paused and leaves out earlier pauses", () => {
    expect(playedMinutes({ now: at(21), startedAt: at(19), pausedAt: m(20) })).toBe(60);
    expect(playedMinutes({ now: at(21), startedAt: at(19), pausedMinutes: 15 })).toBe(105);
    expect(playedMinutes({ now: at(22), startedAt: at(19), pausedAt: m(21), pausedMinutes: 15 })).toBe(105);
  });
});

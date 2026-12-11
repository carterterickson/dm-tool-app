// Smart Home (wayfinding choice 13, A): the mode from play dates, and the prep cards' ranking.
import { describe, expect, it } from "vitest";
import { arcsInPlay, daysBetween, friendlyDate, homeMode, rankPcs, usualWeekday, worldToMove, type ModeSession } from "@/features/home/plan";
import type { StoryRow } from "@/features/sessions/prep";
import type { SpotlightRow } from "@/features/story/living";

const s = (number: number, status: string, play_date: string | null): ModeSession => ({ id: `s${number}`, number, title: "", status, play_date });
// Saturdays: Nov 21 and Nov 28, 2026; next on Sat Dec 5.
const played = [s(1, "played", "2026-11-21"), s(2, "played", "2026-11-28")];
const row = (id: string, type: string, status: string, fields: Record<string, string> = {}, name = id): StoryRow => ({ id, name, type, status, summary: "", fields });

describe("home mode", () => {
  it("is prep week with days to go, and knows the usual weekday", () => {
    const m = homeMode([...played, s(3, "prepped", "2026-12-05")], "2026-12-01");
    expect(m).toMatchObject({ kind: "prep", daysAway: 4, usual: "Saturday" });
    expect(friendlyDate("2026-12-05")).toBe("Saturday, Dec 5");
  });
  it("is game day on the next session's date, and live once started", () => {
    expect(homeMode([...played, s(3, "prepped", "2026-12-05")], "2026-12-05").kind).toBe("game-day");
    expect(homeMode([...played, s(3, "live", "2026-12-05")], "2026-12-05").kind).toBe("live");
  });
  it("asks for a debrief the day of and the day after a played session", () => {
    const list = [...played, s(3, "planned", null)];
    expect(homeMode(list, "2026-11-29")).toMatchObject({ kind: "day-after", session: { number: 2 }, next: { number: 3 } });
    expect(homeMode(list, "2026-11-30").kind).toBe("prep");
  });
  it("plans a new session when every session is played, and waits for the browser's date", () => {
    expect(homeMode(played, "2026-12-10").kind).toBe("plan");
    expect(homeMode([...played, s(3, "prepped", "2026-11-29")], null)).toMatchObject({ kind: "prep", daysAway: null });
  });
  it("needs two sessions on a weekday to call it usual", () => {
    expect(usualWeekday(["2026-11-21"])).toBeNull();
    expect(usualWeekday(["2026-11-21", "2026-11-28", "2026-11-25", null])).toBe("Saturday");
    expect(daysBetween("2026-11-28", "2026-12-05")).toBe(7);
  });
});

describe("prep cards", () => {
  it("shows each active arc's beat in play and the one after", () => {
    const rows = [
      row("a1", "arc", "active", { current_beat: "b2" }, "The dark lighthouse"),
      row("a2", "arc", "resolved", {}, "Old business"),
      row("b1", "beat", "done", { arc: "a1", order: "1" }, "Wreck"),
      row("b2", "beat", "in play", { arc: "a1", order: "2" }, "Valve"),
      row("b3", "beat", "planned", { arc: "a1", order: "3" }, "Lamp Night"),
    ];
    expect(arcsInPlay(rows)).toEqual([{ id: "a1", name: "The dark lighthouse", now: "Valve", next: "Lamp Night", done: 1, total: 3 }]);
  });

  it("ranks PCs: missed spotlight, then away, then hook in play, then least spotlight", () => {
    const pcs = [
      row("p1", "pc", "active", { goals: "Pay the debt" }, "Brannoc"),
      row("p2", "pc", "absent", {}, "Seraphine"),
      row("p3", "pc", "active", { hooks: "[in play] Her sister's letter" }, "Wren"),
      row("p4", "pc", "active", {}, "Tamsin"),
      row("p5", "pc", "dead", {}, "Gone"),
    ];
    const spot = (pc: StoryRow, total: number, needsMoment = false): SpotlightRow => ({ pc, perSession: [], total, needsMoment });
    const ranked = rankPcs(pcs, [spot(pcs[0], 5), spot(pcs[1], 4), spot(pcs[2], 4), spot(pcs[3], 1, true)]);
    expect(ranked.map((p) => p.name)).toEqual(["Tamsin", "Seraphine", "Wren", "Brannoc"]);
    expect(ranked[0].reasons).toEqual(["needs a spotlight moment"]);
    expect(ranked[2]).toMatchObject({ hook: "Her sister's letter", reasons: ["hook in play"] });
    expect(ranked[3].goal).toBe("Pay the debt");
  });

  it("reads who was away or late from last session's attendance before the PC's status", () => {
    const pcs = [row("p1", "pc", "absent", {}, "Seraphine"), row("p2", "pc", "active", {}, "Wren"), row("p3", "pc", "active", {}, "Tamsin")];
    const ranked = rankPcs(pcs, [], { p1: "present", p2: "absent", p3: "late" });
    expect(ranked.map((p) => [p.name, p.reasons])).toEqual([
      ["Wren", ["was away last time"]],
      ["Tamsin", ["was late last time"]],
      ["Seraphine", []],
    ]);
  });

  it("lists factions and fronts closest to their goal first", () => {
    const rows = [
      row("f1", "faction", "active", { goal: "Wealth" }, "House Fenmoor"),
      row("f2", "faction", "active", {}, "Tide Guild"),
      row("f3", "faction", "destroyed", {}, "Gone"),
      row("c1", "clock", "running", { owner: "f1", filled: "3", segments: "6" }, "The next wreck"),
      row("c2", "clock", "running", { owner: "f2", filled: "1", segments: "4" }, "Dock strike"),
      row("fr", "front", "active", { portents: "Ships vanish\nThe lamp goes dark", portents_done: "1" }, "The Wreckers"),
    ];
    const moves = worldToMove(rows);
    expect(moves.map((m) => m.name)).toEqual(["House Fenmoor", "The Wreckers", "Tide Guild"]);
    expect(moves[0].detail).toBe("The next wreck: 3 of 6");
    expect(moves[1].detail).toBe("Next warning sign: The lamp goes dark");
  });
});

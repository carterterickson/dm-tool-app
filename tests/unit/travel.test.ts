import { describe, expect, it } from "vitest";
import { scripted, seeded } from "@/lib/dice";
import { downtimeByPc, journeyDays, journeyLog, milesPerDay, parseChance, planJourney, rollDowntime, tierOf } from "@/features/travel/travel";

describe("journey math", () => {
  it("pace, terrain and mode set miles per day", () => {
    expect(milesPerDay({ mode: "foot", pace: "normal" })).toBe(24);
    expect(milesPerDay({ mode: "foot", pace: "fast" })).toBe(30);
    expect(milesPerDay({ mode: "foot", pace: "slow", terrain: "rough" })).toBe(9);
    expect(milesPerDay({ mode: "ship", pace: "slow", terrain: "rough" })).toBe(48);
    expect(milesPerDay({ mode: "custom", customMpd: 40 })).toBe(40);
  });
  it("rounds days up", () => {
    expect(journeyDays({ miles: 40, mode: "foot", terrain: "rough" })).toBe(4);
    expect(journeyDays({ miles: 48, mode: "foot" })).toBe(2);
    expect(journeyDays({ miles: 0 })).toBe(0);
    expect(journeyDays({ miles: 10, mode: "custom" })).toBe(0);
  });
  it("reads encounter chances", () => {
    expect(parseChance("1 in 6")).toMatchObject({ die: 6, min: 6 });
    expect(parseChance("2 in 6")).toMatchObject({ die: 6, min: 5 });
    expect(parseChance("18+ on d20")).toMatchObject({ die: 20, min: 18 });
    expect(parseChance("d20 >= 15")).toMatchObject({ die: 20, min: 15, label: "15+ on d20" });
    expect(parseChance("nonsense")).toMatchObject({ die: 6, min: 6 });
  });
});

describe("planJourney", () => {
  it("rolls weather, checks and dates per day", () => {
    const days = planJourney(
      { miles: 60, mode: "foot", checks: "2/day", chance: "1 in 6" },
      scripted([6, 1, 2, 3, 4, 5], 6),
      { weather: () => "Fog", encounter: () => "Wolves", dateOf: (i) => `Day+${i}` },
    );
    expect(days.map((d) => d.miles)).toEqual([24, 24, 12]);
    expect(days[0]).toMatchObject({ weather: "Fog", date: "Day+0" });
    expect(days[0].checks.map((c) => [c.when, c.roll, c.hit, c.encounter])).toEqual([
      ["day", 6, true, "Wolves"],
      ["night", 1, false, undefined],
    ]);
    expect(journeyLog(days).split("\n")[0]).toBe("Day 1 (Day+0): 24 mi. Fog. Day encounter: Wolves");
  });
  it("every other day checks only odd days", () => {
    const days = planJourney({ miles: 96, mode: "foot", checks: "1/2days" }, seeded(3));
    expect(days.map((d) => d.checks.length)).toEqual([1, 0, 1, 0]);
  });
  it("hit rate matches the chance", () => {
    const days = planJourney({ miles: 24 * 300, mode: "foot", checks: "1/day", chance: "1 in 6" }, seeded(9));
    const rate = days.filter((d) => d.checks[0].hit).length / days.length;
    expect(rate).toBeGreaterThan(0.1);
    expect(rate).toBeLessThan(0.25);
  });
});

describe("downtime", () => {
  it("tiers and activity text", () => {
    expect([9, 10, 15, 21].map(tierOf)).toEqual(["setback", "some", "solid", "great"]);
    const r = rollDowntime("research", 3, scripted([14], 20));
    expect(r).toMatchObject({ roll: 14, total: 17, tier: "solid", text: "Two useful facts." });
    expect(rollDowntime("unknown", 0, scripted([20], 20)).text).toBe("It works well.");
  });
  it("totals days per PC, newest session first", () => {
    const m = downtimeByPc([
      { id: "a", name: "", fields: { pc: "p1", days: "5", session: "3" } },
      { id: "b", name: "", fields: { pc: "p1", days: "2", session: "4" } },
      { id: "c", name: "", fields: { pc: "p2", days: "x" } },
    ]);
    expect(m.get("p1")?.days).toBe(7);
    expect(m.get("p1")?.rows.map((r) => r.id)).toEqual(["b", "a"]);
    expect(m.get("p2")?.days).toBe(0);
  });
});

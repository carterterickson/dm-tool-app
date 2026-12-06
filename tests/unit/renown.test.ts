import { describe, expect, it } from "vitest";
import { applyChange, clamp, parsePerks, perksAt, suggestions, tierOf, type Consequence } from "@/features/renown/renown";

describe("renown", () => {
  it("tiers by score and clamps to ±10", () => {
    expect([-10, -6, -5, 0, 2, 5, 8, 10].map((n) => tierOf(n).label)).toEqual(["Enemies", "Enemies", "Distrusted", "Unknown", "Known", "Respected", "Champions", "Champions"]);
    expect(clamp(14)).toBe(10);
    expect(clamp(-12)).toBe(-10);
  });
  it("perks switch on past their threshold, both ways", () => {
    const perks = parsePerks("5 | Free passage\n-3 | Double fees\n−6 | Attacked on sight\nnot a perk\n2: Directions");
    expect(perks.map((p) => p.at)).toEqual([-6, -3, 2, 5]);
    expect(perksAt(3, perks)).toEqual({ active: [{ at: 2, text: "Directions" }], next: { at: 5, text: "Free passage" } });
    expect(perksAt(-4, perks).active.map((p) => p.text)).toEqual(["Double fees"]);
    expect(perksAt(-7, perks).active.map((p) => p.text)).toEqual(["Attacked on sight", "Double fees"]);
  });
  it("suggests changes from consequences once, skipping dropped and handled ones", () => {
    const tracks = [{ id: "t1", name: "", fields: { toward: "guild", applied: "c3" } }];
    const cons: Consequence[] = [
      { id: "c1", name: "Sank the skiff", status: "due", fields: { affects: "guild", renown: "-1" } },
      { id: "c2", name: "Dropped", status: "dropped", fields: { affects: "guild", renown: "+2" } },
      { id: "c3", name: "Already applied", status: "resolved", fields: { affects: "guild", renown: "+1" } },
      { id: "c4", name: "No track", status: "due", fields: { affects: "other", renown: "+1" } },
      { id: "c5", name: "No standing", status: "due", fields: { affects: "guild" } },
    ];
    expect(suggestions(tracks, cons).map((s) => [s.consequence.id, s.by])).toEqual([["c1", -1]]);
  });
  it("applying writes score, a history line and marks the consequence handled", () => {
    const t = { id: "t1", name: "", fields: { score: "4", log: "old line", applied: "c0" } };
    expect(applyChange(t, 2, "Saved the ferry", "c1")).toEqual({ score: "6", log: "+2: Saved the ferry (now 6, respected)\nold line", applied: "c0,c1" });
    expect(applyChange({ id: "t", name: "", fields: { score: "9" } }, 3, "").score).toBe("10");
  });
});

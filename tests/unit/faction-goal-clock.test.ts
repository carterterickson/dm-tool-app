import { describe, expect, it } from "vitest";
import { factionGoalClock } from "@/features/story/living";

const clock = (id: string, owner?: string): { id: string; fields: Record<string, string> } => ({ id, fields: owner ? { owner } : {} });

// Codex review on PR 217: factions are world-wide and clocks per campaign, so each campaign finds its own.
describe("factionGoalClock", () => {
  it("uses goal_clock when that clock is in this campaign", () => {
    expect(factionGoalClock({ id: "f", fields: { goal_clock: "a" } }, [clock("b", "f"), clock("a")])?.id).toBe("a");
  });
  it("falls back to the campaign clock the faction owns", () => {
    expect(factionGoalClock({ id: "f", fields: { goal_clock: "other-campaign" } }, [clock("x"), clock("b", "f")])?.id).toBe("b");
  });
  it("finds none when the campaign has no clock for the faction", () => {
    expect(factionGoalClock({ id: "f", fields: {} }, [clock("x", "g")])).toBeUndefined();
  });
});

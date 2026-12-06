import { describe, expect, it } from "vitest";
import { attitudeFor, attitudeShift, logAttitude } from "@/features/renown/renown";

describe("attitude follows renown (T-01.05.06)", () => {
  it("maps scores to bands", () => {
    expect([-10, -6, -5, -2, -1, 1, 2, 4, 5, 10].map(attitudeFor)).toEqual(["hostile", "hostile", "wary", "wary", "neutral", "neutral", "friendly", "friendly", "allied", "allied"]);
  });

  it("shifts only when a band is crossed", () => {
    expect(attitudeShift(-4, -5, "wary")).toBeNull();
    expect(attitudeShift(-5, -6, "wary")).toBe("hostile");
    expect(attitudeShift(1, 2, "neutral")).toBe("friendly");
  });

  it("keeps a hand-set attitude inside a band and skips a no-op", () => {
    expect(attitudeShift(0, 1, "hostile")).toBeNull();
    expect(attitudeShift(-5, -6, "hostile")).toBeNull();
  });

  it("logs newest first", () => {
    const log = logAttitude("neutral → wary: set by hand", "wary", "hostile", "Freed the prisoners");
    expect(log.split("\n")).toEqual(["wary → hostile: Freed the prisoners", "neutral → wary: set by hand"]);
    expect(logAttitude("", undefined, "wary", "")).toBe("unset → wary");
  });
});

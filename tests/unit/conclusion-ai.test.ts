import { describe, expect, it } from "vitest";
import { parseConclusion } from "@/features/story/ai-parse";

describe("parseConclusion", () => {
  it("splits the truth from why it matters", () => {
    expect(parseConclusion("The keeper is paid to let the light fail — Once they know, they can turn Orrin against the governor.")).toEqual({
      name: "The keeper is paid to let the light fail",
      summary: "Once they know, they can turn Orrin against the governor.",
    });
  });
  it("drops a 'why it matters:' lead and a trailing period", () => {
    expect(parseConclusion("Ysolde set the fire. — why it matters: it clears the miller's son")).toEqual({ name: "Ysolde set the fire", summary: "it clears the miller's son" });
  });
  it("keeps a plain option as the name with no summary", () => {
    expect(parseConclusion("The duke is a doppelganger")).toEqual({ name: "The duke is a doppelganger", summary: "" });
  });
  it("caps the lengths the database takes", () => {
    const r = parseConclusion(`${"a".repeat(70)} — ${"b".repeat(900)}`);
    expect(r.name.length).toBeLessThanOrEqual(200);
    expect(r.summary.length).toBe(500);
  });
});

describe("parseConclusion with a long name", () => {
  it("splits a truth longer than 80 characters", () => {
    const truth = "Archchancellor Valdemarius secretly finances the Blackwater Brotherhood through stolen relics";
    expect(parseConclusion(`${truth} — Exposing him splits the college.`)).toEqual({ name: truth, summary: "Exposing him splits the college." });
  });
});

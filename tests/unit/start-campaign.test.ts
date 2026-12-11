import { describe, expect, it } from "vitest";
import { firstSessionPrep, isMeetingTitle, openingName, openingNote, meetingPlan, readPath, scheduleLine } from "@/features/start/start";

describe("start a campaign", () => {
  it("reads the path", () => {
    expect(readPath("solo")).toBe("solo");
    expect(readPath("table")).toBe("table");
    expect(readPath("x")).toBeNull();
  });

  it("writes the schedule as a sentence", () => {
    expect(scheduleLine({ play_day: "Fridays", play_time: "19:00", cadence: "biweekly" })).toBe("Fridays at 7:00 PM, every other week");
    expect(scheduleLine({ play_time: "00:30" })).toBe("at 12:30 AM");
    expect(scheduleLine({ play_day: "Someday", play_time: "7pm" })).toBe("");
  });

  it("plans one meeting in two parts, or two meetings", () => {
    const one = meetingPlan(false);
    expect(one.map((p) => p.title)).toEqual(["Session zero"]);
    const parts = one[0].prep.sections.filter((s) => !s.hidden).map((s) => s.title);
    expect(parts).toEqual(["Part 1 · Before characters", "Part 2 · Build together"]);
    const two = meetingPlan(true);
    expect(two.map((p) => p.title)).toEqual(["Session −1: pitch and safety", "Session zero"]);
    expect(two[1].prep.sections[0].items.map((i) => i.text)).toContain("Each character gets a short, mid and long-term goal");
  });

  it("puts the start situation in session 1's strong start", () => {
    const prep = firstSessionPrep("  The ferry sinks.  ");
    expect(prep.sections.find((s) => s.key === "strong_start")?.items.map((i) => i.text)).toEqual(["The ferry sinks."]);
    expect(firstSessionPrep("").sections.every((s) => s.items.length === 0)).toBe(true);
  });
});

describe("isMeetingTitle", () => {
  it("knows the setup meetings from play sessions", () => {
    for (const p of [...meetingPlan(false), ...meetingPlan(true)]) expect(isMeetingTitle(p.title)).toBe(true);
    expect(isMeetingTitle("Session 1")).toBe(false);
    expect(isMeetingTitle(null)).toBe(false);
  });
});

describe("opening block (usage test pick, Dec 10)", () => {
  const opening = { id: "11111111-2222-4333-8444-555555555555", name: "The ash bell" };
  it("makes the opening block tonight's block 1 and links it from the strong start", () => {
    const prep = firstSessionPrep("The ash bell rings at dusk.", opening);
    expect(prep.blocks?.order).toEqual([opening.id]);
    expect(prep.sections.find((s) => s.key === "strong_start")?.items[0]?.text).toBe(`@[The ash bell](${opening.id}): The ash bell rings at dusk.`);
    expect(firstSessionPrep("The ash bell rings at dusk.").blocks).toBeUndefined();
  });
  it("names the block from the first sentence when the AI can't", () => {
    expect(openingName("The ferry sinks. Everyone swims.")).toBe("The ferry sinks");
    expect(openingName("")).toBe("The opening scene");
    const long = openingName("A procession of ash-grey pilgrims winds up the mountain road toward the silent shrine of the broken oath");
    expect(long.length).toBeLessThanOrEqual(61);
    expect(long.endsWith("…")).toBe(true);
    expect(openingNote("  x  ")).toBe("x");
  });
});

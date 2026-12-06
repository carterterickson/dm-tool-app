import { describe, expect, it } from "vitest";
import { recapSummary, rememberTimeline, shortDate } from "@/features/memory/remember";

describe("recapSummary", () => {
  it("uses the What happened part of a template recap, with mentions as names", () => {
    const md = "**Where we were.** The mill road.\n\n**What happened.** Goblins burned @[Hollow Mill](e0000000-0000-4000-8000-000000000005). Marrow lived.\n\n**Where we are now.** The cellar.";
    expect(recapSummary(md)).toBe("Goblins burned Hollow Mill. Marrow lived.");
  });
  it("falls back to the first paragraph with text", () => {
    expect(recapSummary("\n\nThey met the Grey Lady.\n\nLater, fire.")).toBe("They met the Grey Lady.");
  });
  it("ignores empty template prompts", () => {
    expect(recapSummary("**What happened.** _Add what happened_")).toBe("");
  });
});

describe("shortDate", () => {
  it("formats a play date and tolerates none", () => {
    expect(shortDate("2026-11-28")).toBe("Nov 28");
    expect(shortDate(null)).toBe("");
  });
});

describe("rememberTimeline", () => {
  const s = (number: number, status: string, recap = "") => ({ number, status, recap });
  it("puts the newest played session in focus and picks the next one to run", () => {
    const t = rememberTimeline([s(6, "planned"), s(7, "planned"), s(5, "played", "x"), s(4, "played", "y"), s(3, "played")]);
    expect(t.latest?.number).toBe(5);
    expect(t.earlier.map((x) => x.number)).toEqual([4, 3]);
    expect(t.next?.number).toBe(6);
  });
  it("handles a brand-new campaign", () => {
    const t = rememberTimeline([s(1, "planned")]);
    expect(t.latest).toBeNull();
    expect(t.next?.number).toBe(1);
  });
});

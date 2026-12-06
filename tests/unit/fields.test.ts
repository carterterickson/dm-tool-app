import { describe, expect, it } from "vitest";
import { normalizeField, parseClock, splitFields } from "@/features/lore/registry";

describe("field types (T-01.02.01)", () => {
  it("keeps only known multi-select options, once each", () => {
    expect(normalizeField({ kind: "multi", options: ["coast", "forest"] }, "forest, coast, forest, moon")).toBe("forest, coast");
  });
  it("stores checkboxes as yes or nothing", () => {
    expect(normalizeField({ kind: "check" }, "yes")).toBe("yes");
    expect(normalizeField({ kind: "check" }, "nope")).toBe("");
  });
  it("accepts only valid dice formulas", () => {
    expect(normalizeField({ kind: "dice" }, "2d6 + 3")).toBe("2d6+3");
    expect(normalizeField({ kind: "dice" }, "lots of damage")).toBe("");
  });
  it("accepts only https image links", () => {
    expect(normalizeField({ kind: "image" }, "https://example.com/map.png")).toBe("https://example.com/map.png");
    expect(normalizeField({ kind: "image" }, "javascript:alert(1)")).toBe("");
    expect(normalizeField({ kind: "image" }, "http://example.com/a.png")).toBe("");
  });
  it("clamps progress clocks to 2–12 segments", () => {
    expect(normalizeField({ kind: "clock" }, "3 / 6")).toBe("3/6");
    expect(normalizeField({ kind: "clock" }, "9/4")).toBe("4/4");
    expect(normalizeField({ kind: "clock" }, "1/40")).toBe("1/12");
    expect(parseClock("2/6")).toEqual({ filled: 2, total: 6 });
  });
  it("rejects numbers that aren't numbers and select values off the list", () => {
    expect(normalizeField({ kind: "number" }, "12")).toBe("12");
    expect(normalizeField({ kind: "number" }, "twelve")).toBe("");
    expect(normalizeField({ kind: "select", options: ["rare"] }, "mythic")).toBe("");
  });
  it("splits a template into player-safe and DM-only values", () => {
    const { open, dm } = splitFields("faction", { goal: "Own the harbor", progress: "2/6" });
    expect(open).toEqual({ goal: "Own the harbor" });
    expect(dm).toEqual({ progress: "2/6" });
  });
});

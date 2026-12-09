import { describe, expect, it } from "vitest";
import { clampFocus, cover, cutShares, defaultFocus, dragFocus, offsetFor } from "@/features/lore/frame";

describe("banner framing (card #423)", () => {
  it("centres scenes and lifts portraits by default", () => {
    expect(defaultFocus(3)).toBe(50);
    expect(defaultFocus(0.75)).toBe(25);
    expect(defaultFocus(null)).toBe(25);
  });

  it("covers a wide frame with a tall picture, cutting top and bottom", () => {
    const c = cover(0.75, 600, 200);
    expect(c.w).toBe(600);
    expect(c.h).toBe(800);
    expect(c.overflow).toBe(600);
  });

  it("cuts nothing off top or bottom when the picture is wider than the frame", () => {
    expect(cover(4, 600, 200)).toEqual({ w: 800, h: 200, overflow: 0 });
    expect(dragFocus(40, 120, 0)).toBe(40);
  });

  it("dragging the picture down shows more of its top", () => {
    expect(dragFocus(50, 300, 600)).toBe(0);
    expect(dragFocus(50, -150, 600)).toBe(75);
    expect(dragFocus(10, 600, 600)).toBe(0);
    expect(dragFocus(90, -600, 600)).toBe(100);
  });

  it("matches CSS object-position: focus 0 shows the top edge, 100 the bottom", () => {
    expect(offsetFor(0, 600)).toBe(0);
    expect(offsetFor(100, 600)).toBe(600);
    expect(cutShares(25, 600, 800)).toEqual({ top: 0.1875, bottom: 0.5625 });
  });

  it("keeps focus inside 0 to 100", () => {
    expect(clampFocus(-5)).toBe(0);
    expect(clampFocus(140)).toBe(100);
    expect(clampFocus(33.333)).toBe(33.3);
  });
});

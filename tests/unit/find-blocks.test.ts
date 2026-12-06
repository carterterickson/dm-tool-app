import { describe, expect, it } from "vitest";
import { findBlocks, iou } from "@/features/library/find-blocks";

/** A cream page with framed boxes drawn as 2 px grey rules, plus some "text" noise. */
function page(boxes: [number, number, number, number][], W = 800, H = 1000) {
  const data = new Uint8Array(W * H).fill(240);
  const set = (x: number, y: number, v: number) => {
    if (x >= 0 && x < W && y >= 0 && y < H) data[y * W + x] = v;
  };
  for (let y = 0; y < H; y += 14)
    for (let x = 40; x < W - 40; x += 3)
      if ((x * 7 + y) % 5 === 0) set(x, y, 60); // text speckle
  for (const [x0, y0, x1, y1] of boxes) {
    for (let y = y0; y <= y1; y++)
      for (const x of [x0, x0 + 1, x1, x1 + 1]) set(x, y, 120);
    for (let x = x0; x <= x1; x++)
      for (const y of [y0, y0 + 1, y1, y1 + 1]) set(x, y, 120);
  }
  return { data, width: W, height: H };
}

describe("findBlocks", () => {
  it("finds two stacked boxes in the right column", () => {
    const found = findBlocks(
      page([
        [420, 60, 760, 480],
        [420, 520, 760, 960],
      ]),
    );
    expect(found).toHaveLength(2);
    expect(found[0].y).toBeLessThan(found[1].y);
    expect(
      iou(found[0], { x: 0.525, y: 0.06, w: 0.425, h: 0.42 }),
    ).toBeGreaterThan(0.9);
  });

  it("finds a full-width box", () => {
    const found = findBlocks(page([[60, 500, 740, 960]]));
    expect(found).toHaveLength(1);
    expect(found[0].w).toBeGreaterThan(0.8);
  });

  it("finds nothing on a page with only text", () => {
    expect(findBlocks(page([]))).toEqual([]);
  });
});

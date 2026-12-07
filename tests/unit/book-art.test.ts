import { describe, expect, it } from "vitest";
import { artTitle, matchArt, type PlacedEntry } from "@/features/library/art-match";
import { avoidText, findArt, inLines, TUNING } from "@/features/library/find-art";
import type { LayerItem } from "@/features/library/layer-text";

// Synthetic pages only: no book content lives in the repo.
const W = 600;
const H = 800;

function page(paper: [number, number, number] = [240, 232, 214]) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) data.set([...paper, 255], i * 4);
  return { data, width: W, height: H };
}

function fill(p: ReturnType<typeof page>, x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number) => [number, number, number]) {
  for (let y = Math.round(y0 * H); y < Math.round(y1 * H); y++)
    for (let x = Math.round(x0 * W); x < Math.round(x1 * W); x++) p.data.set([...f(x, y), 255], (y * W + x) * 4);
}

/** Lines of "text": thin dark strokes with gaps, like a column of print. */
function text(p: ReturnType<typeof page>, x0: number, y0: number, x1: number, y1: number, ink: [number, number, number] = [40, 36, 32]) {
  const words: LayerItem[] = [];
  for (let y = y0; y + 0.012 < y1; y += 0.02) {
    fill(p, x0, y, x1, y + 0.012, (x) => (x % 7 < 2 || x % 31 > 27 ? ink : [240, 232, 214]));
    for (let x = x0; x + 0.06 < x1; x += 0.08) words.push({ str: "words", x, y, w: 0.06, h: 0.012 });
  }
  return words;
}

/** A painting: colourful, varied. */
const paint = (x: number, y: number): [number, number, number] => [(x * 3) % 200 + 40, (y * 5) % 160 + 30, ((x + y) * 2) % 120 + 80];

describe("findArt", () => {
  it("finds a painting beside a column of text", () => {
    const p = page();
    const words = text(p, 0.05, 0.05, 0.45, 0.95);
    fill(p, 0.55, 0.1, 0.92, 0.5, paint);
    for (const t of [undefined, words]) {
      const boxes = findArt(p, t);
      expect(boxes).toHaveLength(1);
      const [b] = boxes;
      expect(b.x).toBeGreaterThan(0.5);
      expect(b.x).toBeLessThan(0.56);
      expect(b.y).toBeLessThan(0.11);
      expect(b.x + b.w).toBeGreaterThan(0.91);
      expect(b.y + b.h).toBeGreaterThan(0.49);
      expect(b.y + b.h).toBeLessThan(0.55);
    }
  });

  it("takes in a faint chain hanging off a drawing", () => {
    const p = page();
    const words = text(p, 0.05, 0.05, 0.45, 0.95);
    fill(p, 0.6, 0.1, 0.9, 0.4, paint);
    // Two thin grey strands below the drawing: too faint for the normal bar.
    for (const x of [0.6, 0.89]) fill(p, x, 0.4, x + 0.0035, 0.7, () => [120, 116, 108]);
    const bottom = (t: typeof TUNING) => findArt(p, words, t).map((b) => b.y + b.h)[0];
    expect(bottom({ ...TUNING, edge: 0 })).toBeLessThan(0.42);
    // Widened past the edge, as far as a third of the drawing's own height.
    expect(bottom(TUNING)).toBeGreaterThan(0.48);
  });

  it("doesn't take a lightly shaded text panel for a picture", () => {
    const p = page([255, 255, 255]);
    fill(p, 0.1, 0.1, 0.9, 0.6, () => [218, 218, 218]);
    // Its words (a sidebar's text layer) sit on the panel; the page's other text is below.
    const words = [...text(p, 0.1, 0.65, 0.9, 0.95)];
    for (let y = 0.12; y < 0.58; y += 0.05) words.push({ str: "sidebar", x: 0.15, y, w: 0.1, h: 0.012 });
    expect(findArt(p, words)).toEqual([]);
  });

  it("finds nothing on a page of text, coloured headings included", () => {
    const p = page();
    const words = [...text(p, 0.05, 0.05, 0.45, 0.95), ...text(p, 0.55, 0.05, 0.95, 0.95)];
    for (let y = 0.1; y < 0.9; y += 0.2) fill(p, 0.05, y, 0.3, y + 0.015, () => [150, 40, 30]);
    expect(findArt(p)).toEqual([]);
    expect(findArt(p, words)).toEqual([]);
  });

  it("isn't fooled by tinted parchment", () => {
    const p = page([214, 190, 150]);
    text(p, 0.05, 0.05, 0.95, 0.95, [60, 45, 30]);
    expect(findArt(p)).toEqual([]);
  });

  it("drops a painted page border", () => {
    const p = page();
    text(p, 0.05, 0.05, 0.95, 0.85);
    fill(p, 0, 0.9, 1, 1, paint);
    expect(findArt(p)).toEqual([]);
  });
});

describe("matchArt", () => {
  const e = (page: number, x: number, y: number, name: string): PlacedEntry<string> => ({ page, box: { x, y, w: 0.4, h: 0.3 }, ref: name, name });

  it("gives a picture to the nearest entry on its page", () => {
    const entries = [e(5, 0.05, 0.1, "Goblin"), e(5, 0.55, 0.6, "Hobgoblin")];
    const m = matchArt(5, [{ x: 0.55, y: 0.05, w: 0.4, h: 0.45 }], entries, new Set());
    expect(m[0].entry?.name).toBe("Hobgoblin");
  });

  it("gives full-page art to the first entry on the next page", () => {
    const entries = [e(6, 0.55, 0.6, "Dragon Wyrmling"), e(6, 0.05, 0.1, "Young Dragon")];
    const m = matchArt(5, [{ x: 0, y: 0, w: 1, h: 1 }], entries, new Set());
    expect(m[0].entry?.name).toBe("Young Dragon");
  });

  it("gives each entry one picture; a second one is titled after it but stands alone", () => {
    const taken = new Set<string>();
    const entries = [e(5, 0.05, 0.1, "Goblin")];
    const m = matchArt(5, [{ x: 0.5, y: 0.1, w: 0.4, h: 0.4 }, { x: 0.5, y: 0.6, w: 0.2, h: 0.2 }], entries, taken);
    expect(m.map((x) => x.entry?.name ?? null)).toEqual(["Goblin", null]);
    expect(m[1].name).toBe("Goblin");
    expect(artTitle(m[1].name, "MM", 12, 16, 2)).toBe("Goblin (2)");
  });

  it("names a lone picture by book and page", () => {
    expect(matchArt(5, [{ x: 0, y: 0, w: 1, h: 0.5 }], [], new Set())[0]).toMatchObject({ entry: null, name: null });
    expect(artTitle(null, "Monster Manual", 12, 16, 1)).toBe("Monster Manual, page 12");
    expect(artTitle(null, "Monster Manual", null, 16, 1)).toBe("Monster Manual, page 16");
  });
});

describe("avoidText", () => {
  const line = (x: number, y: number, n: number): LayerItem[] => Array.from({ length: n }, (_, i) => ({ str: "word", x: x + i * 0.05, y, w: 0.04, h: 0.012 }));

  it("cuts a picture back from a paragraph printed over its corner", () => {
    const words = [0.6, 0.62, 0.64, 0.66].flatMap((y) => line(0.6, y, 6));
    // Cutting the bottom keeps more picture than cutting the side.
    const area = (c: { w: number; h: number }) => c.w * c.h;
    const b = avoidText({ x: 0, y: 0, w: 1, h: 0.7 }, words, area, 0.5);
    expect(b.y + b.h).toBeLessThan(0.6);
    expect(b.w).toBeCloseTo(1);
    // When the picture is mostly on the left, the side cut wins.
    const left = avoidText({ x: 0, y: 0, w: 1, h: 0.7 }, words, (c) => Math.max(0, Math.min(c.x + c.w, 0.55) - c.x) * c.h, 0.5);
    expect(left.x + left.w).toBeLessThan(0.6);
    expect(left.h).toBeCloseTo(0.7);
  });

  it("keeps the text in rather than cut away a big piece of the picture", () => {
    // A heading printed over the art (the Balor, the Assassin): every cut loses more than a
    // tenth of the picture, so by default the box stays whole.
    const words = [0.6, 0.62, 0.64, 0.66].flatMap((y) => line(0.6, y, 6));
    expect(avoidText({ x: 0, y: 0, w: 1, h: 0.7 }, words)).toEqual({ x: 0, y: 0, w: 1, h: 0.7 });
  });

  it("leaves a short label and scattered specks alone", () => {
    const label = line(0.2, 0.5, 3);
    const specks: LayerItem[] = [0.1, 0.3, 0.5, 0.7, 0.9].flatMap((x) => [0.1, 0.4].map((y) => ({ str: "rrz", x, y, w: 0.02, h: 0.01 })));
    expect(inLines(specks)).toEqual([]);
    expect(avoidText({ x: 0, y: 0, w: 1, h: 0.7 }, [...label, ...specks])).toEqual({ x: 0, y: 0, w: 1, h: 0.7 });
  });
});

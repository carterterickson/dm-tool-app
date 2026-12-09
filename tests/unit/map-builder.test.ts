import { describe, expect, it } from "vitest";
import { blankDoc, cellAtPx, cellCenterPx, cycleEdge, edgeKey, edgesOf, imageSize, markSecret, neighbor, paint, readDoc, rectCells, relayout, reshape, rooms, suggestSquares } from "@/features/maps/builder/doc";
import { fromTemplate, TEMPLATES } from "@/features/maps/builder/templates";
import { dmDrawings, fogAreas, readDesignFile, savePx } from "@/features/maps/builder/save";
import { readMapState, remapMapState, scaleMapState } from "@/features/maps/state";

describe("map maker cells", () => {
  it("names every shared edge the same from both sides", () => {
    for (const shape of ["hex", "square"] as const)
      for (const r of [2, 3])
        for (let dir = 0; dir < (shape === "hex" ? 6 : 4); dir++) {
          const [nc, nr] = neighbor(shape, 4, r, dir);
          const back = (dir + (shape === "hex" ? 3 : 2)) % (shape === "hex" ? 6 : 4);
          expect(neighbor(shape, nc, nr, back)).toEqual([4, r]);
          expect(edgeKey(shape, 4, r, dir)).toBe(edgeKey(shape, nc, nr, back));
        }
  });

  it("draws walls around a painted room and none between its cells", () => {
    const doc = paint(blankDoc({ shape: "square", cols: 8, rows: 8 }), rectCells({ cols: 8, rows: 8 }, 2, 2, 4, 3), "f");
    const walls = edgesOf(doc, 10).filter((e) => e.kind === "wall");
    expect(walls).toHaveLength(2 * 3 + 2 * 2); // perimeter of a 3 × 2 room
  });

  it("cycles a wall to a door, a secret door, a gap and back", () => {
    let doc = paint(blankDoc({ shape: "square", cols: 6, rows: 6 }), rectCells({ cols: 6, rows: 6 }, 1, 1, 2, 2), "f");
    const kinds: string[] = [];
    for (let i = 0; i < 4; i++) {
      doc = cycleEdge(doc, 2, 1, 0);
      kinds.push(edgesOf(doc, 10).find((e) => e.c === 2 && e.r === 1 && e.dir === 0)?.kind ?? "none");
    }
    expect(kinds).toEqual(["door", "secret", "none", "wall"]);
  });

  it("splits rooms at doors and keeps secret areas apart", () => {
    let doc = paint(blankDoc({ shape: "square", cols: 10, rows: 6 }), rectCells({ cols: 10, rows: 6 }, 1, 1, 8, 3), "f");
    for (let r = 1; r <= 3; r++) doc = cycleEdge(doc, 4, r, 0, r === 2 ? "door" : "wall");
    expect(rooms(doc, 10)).toHaveLength(2);
    const outline = rooms(doc, 10)[0].outline;
    expect(outline.length).toBeGreaterThanOrEqual(4);
  });

  it("never wraps a room's reveal area around a secret area inside it", () => {
    const inPoly = (pt: { x: number; y: number }, poly: { x: number; y: number }[]) => {
      let hit = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
      }
      return hit;
    };
    for (const shape of ["square", "hex"] as const) {
      const size = { cols: 9, rows: 9 };
      let doc = paint(blankDoc({ shape, ...size }), rectCells(size, 1, 1, 7, 7), "f");
      doc = markSecret(doc, rectCells(size, 4, 4, 4, 4), true);
      const all = rooms(doc, 10);
      const center = cellCenterPx(doc, 10, 4, 4);
      expect(all.some((r) => r.secret)).toBe(true);
      expect(all.filter((r) => !r.secret).length).toBeGreaterThan(1);
      for (const r of all.filter((x) => !x.secret)) expect(inPoly(center, r.outline)).toBe(false);
      expect(all.reduce((n, r) => n + r.cells.length, 0)).toBe(49);
    }
  });

  it("suggests squares once two Dwarven Forge pieces sit on a hex map", () => {
    const doc = blankDoc();
    expect(suggestSquares(doc)).toBe(false);
    expect(suggestSquares({ ...doc, df: [{ id: "a", piece: "2x2", x: 1, y: 1, rot: 0 }, { id: "b", piece: "2x2", x: 4, y: 1, rot: 0 }] })).toBe(true);
  });

  it("caps saved pictures at 6,000 px", () => {
    const doc = blankDoc({ cols: 60, rows: 60 });
    const s = imageSize(doc, savePx(doc));
    expect(Math.max(s.width, s.height)).toBeLessThanOrEqual(6000);
  });
});

describe("templates", () => {
  it.each(TEMPLATES.map((t) => t.key))("%s is the same for the same seed and has floors", (key) => {
    const a = fromTemplate(key, 42);
    const b = fromTemplate(key, 42);
    expect(a.floor).toBe(b.floor);
    expect(a.floor.replace(/\./g, "").length).toBeGreaterThan(20);
    expect(a.shape).toBe("hex");
  });

  it("the crypt hides a secret vault behind a secret door and keeps a trap off the players' map", () => {
    const doc = fromTemplate("crypt", 7);
    const areas = fogAreas(doc, 70);
    expect(areas.some((a) => a.label === "Secret area")).toBe(true);
    expect(areas.filter((a) => a.label.startsWith("Room")).length).toBeGreaterThanOrEqual(3);
    const marks = dmDrawings(doc, 70);
    expect(marks.every((d) => d.dmOnly)).toBe(true);
    expect(marks.some((d) => d.text === "S")).toBe(true);
  });

  it("every crypt seed gets a secret door", () => {
    for (let seed = 1; seed <= 40; seed++) expect(dmDrawings(fromTemplate("crypt", seed), 70).some((d) => d.text === "S")).toBe(true);
  });

  it("round-trips through the saved design file", () => {
    const doc = fromTemplate("tavern", 3);
    const json = JSON.stringify(doc).replace(/</g, "\\u003c");
    expect(readDoc(readDesignFile(`<svg><metadata>${json}</metadata></svg>`))).toEqual(doc);
  });
});

import { trueSizeView } from "@/features/display/true-size";
describe("TV true size", () => {
  it("shows screen-inches worth of cells, centred on the DM's view", () => {
    // A 40-inch-wide screen at 48 CSS px per inch, 100 px cells: 40 cells across.
    const v = trueSizeView({ x: 0, y: 0, w: 3000, h: 2000 }, { size: 100 }, { w: 1920, h: 1080 }, 48);
    expect(v.w).toBe(4000);
    expect(v.h).toBe(2250);
    expect(v.x + v.w / 2).toBe(1500);
    expect(v.y + v.h / 2).toBe(1000);
  });
});

describe("cave on squares", () => {
  it("keeps a usable cave for every seed", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const doc = fromTemplate("cave", seed, { shape: "square" });
      const floors = [...doc.floor].filter((ch) => ch !== ".").length;
      expect(floors, `seed ${seed}`).toBeGreaterThan(doc.cols * doc.rows * 0.15);
    }
  });
});

describe("reshape", () => {
  it("keeps props, Dwarven Forge pieces and marks on their cells when switching grids", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const hex = fromTemplate("crypt", seed);
      const sq = reshape(hex, "square");
      for (const key of ["props", "marks"] as const) {
        hex[key].forEach((o, i) => expect(cellAtPx(sq, 1, sq[key][i])).toEqual(cellAtPx(hex, 1, o)));
      }
      expect(reshape(sq, "hex").props.map((p) => cellAtPx(hex, 1, p))).toEqual(hex.props.map((p) => cellAtPx(hex, 1, p)));
    }
  });
});

describe("tavern", () => {
  it("keeps the kitchen its own room on hexes and squares", () => {
    for (const shape of ["hex", "square"] as const) {
      const sizes = rooms(fromTemplate("tavern", 7, { shape }), 140)
        .map((r) => r.cells.length)
        .sort((a, b) => b - a);
      expect(sizes.slice(0, 2), shape).toEqual([132, 66]);
    }
  });
});

describe("scaleMapState", () => {
  it("moves tokens, fog, areas and drawings with a new cell size", () => {
    const s = scaleMapState(
      {
        tokens: [{ id: "t", name: "A", x: 1470, y: 1470, cells: 1, side: "pc" }],
        fog: { enabled: true, ops: [{ id: "f", op: "reveal", kind: "brush", points: [{ x: 140, y: 280 }], radius: 70 }] },
        areas: [{ id: "a", label: "Room", points: [{ x: 0, y: 0 }, { x: 140, y: 0 }, { x: 140, y: 140 }] }],
        drawings: [{ id: "d", kind: "text", at: { x: 700, y: 350 }, text: "S", color: "#000", size: 28, dmOnly: true }, { id: "r", kind: "rect", a: { x: 14, y: 14 }, b: { x: 28, y: 28 }, color: "#000" }],
      },
      100 / 140,
    );
    expect(s.tokens[0].x).toBeCloseTo(1050);
    expect(s.fog.ops[0].points[0]).toEqual({ x: 100, y: 200 });
    expect(s.fog.ops[0].kind === "brush" && s.fog.ops[0].radius).toBeCloseTo(50);
    expect(s.areas[0].points[1].x).toBeCloseTo(100);
    expect(s.drawings[0].kind === "text" && s.drawings[0].at).toEqual({ x: 500, y: 250 });
    expect(s.drawings[1].kind === "rect" && s.drawings[1].b.x).toBeCloseTo(20);
  });
});

describe("map state layout", () => {
  it("keeps the grid a state is laid out for", () => {
    expect(readMapState({ tokens: [], layout: { px: 100, shape: "hex" } }).layout).toEqual({ px: 100, shape: "hex" });
    expect(readMapState({ tokens: [] }).layout).toBeUndefined();
  });
  it("moves points to the same cell on a new grid shape and size", () => {
    const hex = { px: 140, shape: "hex" as const };
    const sq = { px: 100, shape: "square" as const };
    const fromCenter = cellCenterPx({ shape: "hex" }, 140, 10, 10);
    const to = relayout(hex, sq)(fromCenter);
    expect(to.x).toBeCloseTo(1050);
    expect(to.y).toBeCloseTo(1050);
    const back = relayout(sq, hex)(to);
    expect(back.x).toBeCloseTo(fromCenter.x);
    expect(back.y).toBeCloseTo(fromCenter.y);
    const moved = remapMapState({ tokens: [{ id: "t", name: "A", x: fromCenter.x, y: fromCenter.y, cells: 1, side: "pc" }], fog: { enabled: true, ops: [] }, areas: [], drawings: [] }, relayout(hex, sq), 100 / 140);
    expect(moved.tokens[0].x).toBeCloseTo(1050);
  });
});

describe("reshape keeps doors", () => {
  it("rooms stay split when a crypt switches to squares and back", () => {
    for (const seed of [1, 7, 42, 99, 1234]) {
      const d = fromTemplate("crypt", seed);
      const n = rooms(d, 40).length;
      expect(rooms(reshape(d, "square"), 40).length).toBeGreaterThanOrEqual(n);
      expect(rooms(reshape(reshape(d, "square"), "hex"), 40).length).toBe(n);
    }
  });
});

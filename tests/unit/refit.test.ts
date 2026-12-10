import { describe, expect, it } from "vitest";
import { defaultGrid, hexCenter, pointInPolygon, rectPoints, snapArea } from "@/features/maps/geometry";
import { emptyMapState, refitToGrid } from "@/features/maps/state";

describe("re-fitting drawn areas to a new grid (#540)", () => {
  const sq = defaultGrid(); // 70 px squares
  const hex = { ...sq, type: "hex" as const };

  it("a square box turns into the hexes whose centres it covers", () => {
    const box = rectPoints({ x: 0, y: 0 }, { x: 280, y: 210 });
    const out = snapArea(hex, box, "reveal")!;
    expect(out.length).toBeGreaterThan(6);
    const inside = hexCenter(hex, 1, 1);
    expect(pointInPolygon(inside, out)).toBe(true);
    // Every vertex of the result is a hex corner, so it isn't the old rectangle.
    expect(out).not.toEqual(box);
  });

  it("a cell cut exactly through its centre stays hidden", () => {
    // Squares: an outline through the middle of column 2 (x = 175).
    const cut = rectPoints({ x: 0, y: 0 }, { x: 175, y: 70 });
    const reveal = snapArea(sq, cut, "reveal")!;
    expect(Math.max(...reveal.map((p) => p.x))).toBe(140); // column 2 left out of a reveal
    const hide = snapArea(sq, cut, "hide")!;
    expect(Math.max(...hide.map((p) => p.x))).toBe(210); // and kept in a hide
  });

  it("refits fog boxes and rooms, but not brush strokes or map-maker rooms", () => {
    const s = emptyMapState();
    s.fog.ops = [
      { id: "f1", op: "reveal", kind: "poly", points: rectPoints({ x: 0, y: 0 }, { x: 280, y: 210 }) },
      { id: "f2", op: "reveal", kind: "brush", points: [{ x: 10, y: 10 }], radius: 20 },
    ];
    s.areas = [
      { id: "a1", label: "Hall", points: rectPoints({ x: 0, y: 0 }, { x: 280, y: 210 }) },
      { id: "b-1", label: "Built", points: rectPoints({ x: 0, y: 0 }, { x: 280, y: 210 }) },
    ];
    const r = refitToGrid(s, hex);
    expect(r.fog.ops[0].points).not.toEqual(s.fog.ops[0].points);
    expect(r.fog.ops[1]).toBe(s.fog.ops[1]);
    expect(r.areas[0].points).not.toEqual(s.areas[0].points);
    expect(r.areas[1]).toBe(s.areas[1]);
    expect(refitToGrid(s, { ...sq, type: "none" })).toBe(s);
  });
});

describe("snapArea keeps shapes it can't trace as one outline", () => {
  it("two rooms joined by a thin corridor keep the drawn shape", () => {
    const g = { ...defaultGrid(), type: "square" as const, size: 70, offsetX: 0, offsetY: 0 };
    // Room 0-70, corridor 10 px tall across column 70-140, room 140-210.
    const poly = [
      { x: 0, y: 0 }, { x: 70, y: 0 }, { x: 70, y: 10 }, { x: 140, y: 10 }, { x: 140, y: 0 }, { x: 210, y: 0 },
      { x: 210, y: 70 }, { x: 140, y: 70 }, { x: 140, y: 20 }, { x: 70, y: 20 }, { x: 70, y: 70 }, { x: 0, y: 70 },
    ];
    expect(snapArea(g, poly, "hide")).toBeNull();
  });
});

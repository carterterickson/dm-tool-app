import { describe, expect, it } from "vitest";
import { drillsIn, mapTree } from "@/features/maps/tree";

const m = (id: string, name: string, kind: string, parentId: string | null = null, tags: string[] = []) => ({ id, name, kind, tags, parentId });

describe("mapTree", () => {
  const maps = [
    m("tav", "Drowned Eel taproom", "battle", "town", ["tavern"]),
    m("town", "Saltmere town", "world", "coast"),
    m("coast", "The Shattered Coast", "world", "world"),
    m("world", "Aldmere, the known world", "world"),
    m("road", "Salt road ambush", "battle"),
  ];
  it("puts the biggest unplaced map on top", () => {
    const t = mapTree(maps);
    expect(t.top?.id).toBe("world");
    expect(t.roots.map((r) => r.id)).toEqual(["world", "road"]);
  });
  it("lists what's inside, biggest first, and the path down", () => {
    const t = mapTree(maps);
    expect(t.children("coast").map((c) => c.id)).toEqual(["town"]);
    expect(t.trail("tav").map((c) => c.id)).toEqual(["world", "coast", "town", "tav"]);
  });
  it("ignores missing parents and breaks loops", () => {
    const t = mapTree([m("a", "A region", "world", "b"), m("b", "B region", "world", "a"), m("c", "C", "battle", "gone")]);
    expect(t.roots.length).toBeGreaterThan(0);
    expect(t.roots.map((r) => r.id)).toContain("c");
    for (const x of ["a", "b"]) expect(t.trail(x).length).toBeLessThanOrEqual(2);
  });
  it("small leaf maps open straight away", () => {
    expect(drillsIn(m("t", "Taproom", "battle", null, ["tavern"]), 0)).toBe(false);
    expect(drillsIn(m("t", "Taproom", "battle", null, ["tavern"]), 2)).toBe(true);
    expect(drillsIn(m("r", "Coast", "world", null, ["region"]), 0)).toBe(true);
  });
});

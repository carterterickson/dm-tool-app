import { describe, expect, it } from "vitest";
import { groupByScale, mapScale } from "@/features/maps/scale";

const m = (name: string, kind = "battle", tags: string[] = [], scale?: string) => ({ name, kind, tags, scale });

describe("mapScale", () => {
  it("uses the DM's pick first", () => {
    expect(mapScale(m("Mill cellars", "battle", [], "settlement"))).toBe("settlement");
  });
  it("guesses from names and tags", () => {
    expect(mapScale(m("The Shattered Coast", "world"))).toBe("region");
    expect(mapScale(m("Known world", "world", ["coast"]))).toBe("world");
    expect(mapScale(m("Duskport", "battle", ["port"]))).toBe("settlement");
    expect(mapScale(m("Drowned Eel taproom"))).toBe("building");
    expect(mapScale(m("Mill cellars", "battle", ["dungeon"]))).toBe("room");
  });
  it("falls back on the map kind", () => {
    expect(mapScale(m("Untitled", "world"))).toBe("region");
    expect(mapScale(m("Untitled"))).toBe("building");
  });
});

describe("groupByScale", () => {
  it("orders groups from the biggest area down and drops empty ones", () => {
    const g = groupByScale([m("Mill cellars"), m("The Shattered Coast", "world"), m("Known world", "world", [], "world")]);
    expect(g.map((x) => x.key)).toEqual(["world", "region", "room"]);
  });
});

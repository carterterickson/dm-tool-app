import { describe, expect, it } from "vitest";
import icons from "@iconify-json/game-icons/icons.json";
import { existsSync, readFileSync } from "node:fs";
import catalog from "@/features/compendium/art-catalog.json";
import { ALSO, findArt, findIcons, titleOf } from "@/features/compendium/picture-search";

const names = Object.keys((icons as { icons: Record<string, unknown> }).icons);

describe("picture library search", () => {
  it("puts the exact match first", () => {
    expect(findIcons(names, "Ogre")[0]).toBe("ogre");
    expect(findIcons(names, "fireball")[0]).toBe("fireball");
    expect(findIcons(names, "Goblin Mudrunner")[0]).toBe("goblin");
  });
  it("maps D&D words the icons don't use", () => {
    expect(findIcons(names, "Owlbear").slice(0, 2)).toEqual(["owl", "bear-head"]);
    expect(findIcons(names, "Potion of Healing")[0]).toBe("health-potion");
    expect(findIcons(names, "longsword")[0]).toBe("broadsword");
    expect(findIcons(names, "Beholder")[0]).toBe("beast-eye");
  });
  it("ignores small words and returns nothing for nonsense", () => {
    expect(findIcons(names, "of the")).toEqual([]);
    expect(findIcons(names, "zzqx")).toEqual([]);
  });
  it("only maps to icons that exist", () => {
    expect(Object.values(ALSO).flat().filter((n) => !names.includes(n))).toEqual([]);
  });
  it("titles icon names for buttons", () => {
    expect(titleOf("mimic-chest")).toBe("Mimic chest");
  });
});

describe("portrait art search", () => {
  const art = catalog.pictures;
  const ids = (q: string, n = 6) => findArt(art, q, n).map((e) => e.id);
  it("finds painted art for common monsters and NPCs", () => {
    expect(ids("Ogre")[0]).toBe("monsters-ogre");
    expect(ids("Ogre")).toContain("monsters-young-ogre");
    expect(ids("Goblin Mudrunner")[0]).toMatch(/^goblins-/);
    expect(ids("Lich")).toContain("undead-lich");
    expect(ids("Owlbear")[0]).toMatch(/^monsters-bear/);
    expect(ids("Tavern thug")).toContain("humans-thug");
    expect(ids("Young red dragon")).toContain("monsters-fire-dragon");
  });
  it("returns no art for things it has none of, so icons fill in", () => {
    expect(ids("Potion of Healing")).toEqual([]);
    expect(ids("longsword")).toEqual([]);
    expect(ids("zzqx")).toEqual([]);
  });
  it("has a file for every catalog entry and unique ids", () => {
    expect(new Set(art.map((e) => e.id)).size).toBe(art.length);
    expect(art.filter((e) => !existsSync(`public/art/portraits/${e.id}.webp`))).toEqual([]);
  });
  it("credits every picture and ships the license text", () => {
    const credits = readFileSync("public/art/portraits/CREDITS.md", "utf8");
    expect(art.filter((e) => !credits.includes(`| ${e.id}.webp |`))).toEqual([]);
    expect(readFileSync("public/art/portraits/COPYING-GPL-2.0.txt", "utf8")).toContain("GNU GENERAL PUBLIC LICENSE");
  });
  it("includes named characters from the campaigns", () => {
    expect(art.length).toBeGreaterThan(400);
    expect(ids("vampire")).toContain("c-the-rise-of-wesnoth-vampire-lady");
    expect(ids("king", 20).some((id) => id.startsWith("c-"))).toBe(true);
  });
});

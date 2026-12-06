import { describe, expect, it } from "vitest";
import icons from "@iconify-json/game-icons/icons.json";
import { ALSO, findIcons, titleOf } from "@/features/compendium/picture-search";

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

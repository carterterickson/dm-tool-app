import { describe, expect, it } from "vitest";
import { FRONT_GROUPS, FRONT_KINDS, frontImpulse, frontKindGroups, ownKinds } from "@/features/story/front-kinds";
import { normalizeField, typeDef } from "@/features/lore/registry";

describe("kinds of front (#308)", () => {
  it("holds Dungeon World's 28 kinds plus 17 D&D kinds, in 6 groups", () => {
    expect(FRONT_KINDS.filter((k) => !k.dnd)).toHaveLength(28);
    expect(FRONT_KINDS.filter((k) => k.dnd)).toHaveLength(17);
    expect(FRONT_GROUPS.map((g) => g.label)).toEqual(["Ambitious organizations", "Planar forces", "Arcane enemies", "Hordes", "Cursed places", "Natural forces"]);
    expect(new Set(FRONT_KINDS.map((k) => k.name)).size).toBe(FRONT_KINDS.length);
  });
  it("gives each kind its impulse", () => {
    expect(frontImpulse("Cult")).toBe("to infest from within");
    expect(frontImpulse("made up")).toBe("");
  });
  it("offers kinds the DM wrote, but not listed or old group names", () => {
    expect(ownKinds(["cult", "ambitious organization", "Sea witch", "Sea witch", undefined])).toEqual(["Sea witch"]);
    expect(frontKindGroups(["Sea witch"]).at(-1)).toEqual({ label: "Your kinds", options: ["Sea witch"] });
  });
  it("saves a written-in kind and still saves old ones", () => {
    const f = typeDef("front").fields.find((x) => x.key === "danger")!;
    expect(normalizeField(f, "Sea witch")).toBe("Sea witch");
    expect(normalizeField(f, "ambitious organization")).toBe("ambitious organization");
  });
});

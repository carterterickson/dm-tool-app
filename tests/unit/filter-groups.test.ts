import { describe, expect, it } from "vitest";
import { tagGroups } from "@/components/ui/filter-groups";
import { KIND_GROUPS, KINDS } from "@/features/library/browse";
import { LORE_TYPES, loreTypeGroups } from "@/features/lore/registry";

describe("filter dropdown groups", () => {
  it("puts every lore type in exactly one named group, none in Other", () => {
    const groups = loreTypeGroups();
    const keys = groups.flatMap((g) => g.types.map((t) => t.key));
    expect(keys.sort()).toEqual(LORE_TYPES.map((t) => t.key).sort());
    expect(new Set(keys).size).toBe(keys.length);
    expect(groups.map((g) => g.label)).not.toContain("Other");
  });

  it("sends an unknown lore type to Other", () => {
    const extra = { ...LORE_TYPES[0], key: "brand_new", plural: "New things" };
    const groups = loreTypeGroups([...LORE_TYPES, extra]);
    expect(groups.at(-1)).toMatchObject({ label: "Other" });
    expect(groups.at(-1)!.types.map((t) => t.key)).toEqual(["brand_new"]);
  });

  it("covers every Library type once", () => {
    const kinds = KIND_GROUPS.flatMap((g) => g.kinds);
    expect([...kinds].sort()).toEqual(KINDS.map((k) => k.value).sort());
  });

  it("splits tags into most used and the rest A to Z, each once", () => {
    const tags: [string, number][] = [["b", 1], ["a", 9], ["z", 4], ["c", 2], ["d", 7], ["e", 1], ["f", 3], ["g", 5], ["h", 1]];
    const [most, rest] = tagGroups(tags);
    expect(most.label).toBe("Most used");
    expect(most.tags.map(([t]) => t)).toEqual(["a", "d", "g", "z", "f"]);
    expect(rest.tags.map(([t]) => t)).toEqual(["b", "c", "e", "h"]);
  });

  it("keeps a short tag list in one A to Z group", () => {
    expect(tagGroups([["b", 1], ["a", 2]])).toEqual([{ label: "Tags A–Z", tags: [["a", 2], ["b", 1]] }]);
  });
});

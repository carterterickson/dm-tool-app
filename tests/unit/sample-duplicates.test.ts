import { expect, it } from "vitest";
import { ENTITIES } from "@/features/sample/content";
import { findDuplicates } from "@/features/lore/duplicates";
import { LORE_TYPES } from "@/features/lore/registry";

it("the sample world has one pair to merge, one related pair and one false match on Possible duplicates (review #105)", () => {
  const keys = new Set(LORE_TYPES.map((t) => t.key));
  const ents = ENTITIES.filter((e) => keys.has(e.type)).map((e) => ({ id: e.ref, name: e.name, type: e.type, aliases: e.aliases ?? [] }));
  const pairs = findDuplicates(ents).map((p) => [p.a.name, p.b.name].sort().join(" / "));
  expect(pairs.sort()).toEqual(["Lanternrock / Lanternrock Lighthouse", "Mara / Mara Vey", "Old Pell / Pell"]);
});

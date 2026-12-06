import { describe, expect, it } from "vitest";
import { findDuplicates, mergeSides, normalize, replaceId, type MergeSide } from "@/features/lore/duplicates";

const e = (id: string, name: string, type = "npc", aliases: string[] = []) => ({ id, name, type, aliases });

describe("duplicate detection", () => {
  it("finds exact, alias, near-spelling and contained names", () => {
    const pairs = findDuplicates([
      e("1", "Ysolde Varn"),
      e("2", "Ysolde"),
      e("3", "Ysolda Varn"),
      e("4", "The Tide Guild", "faction"),
      e("5", "Tide Guild", "faction"),
      e("6", "Brann", "npc", ["Old Brann"]),
      e("7", "Old Brann", "npc"),
      e("8", "Duskport", "location"),
      e("9", "Brannock", "npc"),
    ]);
    const ids = pairs.map((p) => [p.a.id, p.b.id, p.why]);
    expect(ids).toContainEqual(["4", "5", "Same name"]);
    expect(ids).toContainEqual(["6", "7", "Name matches an alias"]);
    expect(ids).toContainEqual(["1", "3", "Similar spelling"]);
    expect(ids).toContainEqual(["1", "2", "One name contains the other"]);
    expect(ids.some(([a, b]) => [a, b].includes("8") || [a, b].includes("9"))).toBe(false);
    expect(normalize("Ëlvira's  Rest")).toBe("elvira s rest");
  });
  it("only pairs different types on an exact name", () => {
    expect(findDuplicates([e("1", "Ash", "npc"), e("2", "Ash", "location")])).toHaveLength(1);
    expect(findDuplicates([e("1", "Ashen", "npc"), e("2", "Ashes", "location")])).toHaveLength(0);
  });
});

describe("merge", () => {
  const side = (id: string, over: Partial<MergeSide>): MergeSide => ({ id, name: id, summary: "", status: "", aliases: [], tags: [], md: "", dmMd: "", fields: {}, dmFields: {}, ...over });
  it("takes chosen parts, joins notes, keeps the other name as an alias and repoints self-links", () => {
    const a = side("A", { name: "Ysolde Varn", summary: "Harbormaster", tags: ["duskport"], md: "Runs the docks.", fields: { role: "harbormaster" } });
    const b = side("B", { name: "Ysolde", summary: "Smuggler", tags: ["guild"], md: "Sister of @[Ysolde](B).", fields: { role: "smuggler", home: "L1" }, dmFields: { secret: "Burned the mill" } });
    const m = mergeSides(a, b, { name: "a", summary: "b", status: "a", md: "both", dmMd: "both", fields: { role: "a" } }, "2026-12-02");
    expect(m).toMatchObject({ name: "Ysolde Varn", summary: "Smuggler", aliases: ["Ysolde"], tags: ["duskport", "guild"], fields: { role: "harbormaster", home: "L1" }, dmFields: { secret: "Burned the mill" } });
    expect(m.md).toContain("Runs the docks.");
    expect(m.md).toContain("*Merged from Ysolde (2026-12-02):*");
    expect(m.md).toContain("@[Ysolde](A)");
  });
  it("replaces ids only inside link targets", () => {
    expect(replaceId("@[X](b1) and b1", "b1", "a1")).toBe("@[X](a1) and b1");
  });
});

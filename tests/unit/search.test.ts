import { describe, expect, it } from "vitest";
import { matchEntities, type SearchEntry } from "@/features/lore/search";

const e = (name: string, extra: Partial<SearchEntry> = {}): SearchEntry => ({
  id: name,
  name,
  type: "npc",
  aliases: [],
  tags: [],
  summary: "",
  status: "",
  campaign_id: null,
  ...extra,
});

const index = [
  e("Ysolde Varn", { aliases: ["The Grey Lady"], summary: "Harbormaster of Duskport" }),
  e("Duskport", { type: "location", tags: ["coast"] }),
  e("Goblin Warrens", { type: "location" }),
  e("Captain Brann"),
  e("Brannoc the Elder"),
];

describe("entity search", () => {
  it("finds by name prefix and ranks exact-ish first", () => {
    expect(matchEntities(index, "bran").map((x) => x.name)).toEqual(["Brannoc the Elder", "Captain Brann"]);
    expect(matchEntities(index, "duskport")[0].name).toBe("Duskport");
  });
  it("finds by alias, tag and summary", () => {
    expect(matchEntities(index, "grey lady")[0].name).toBe("Ysolde Varn");
    expect(matchEntities(index, "coast")[0].name).toBe("Duskport");
    expect(matchEntities(index, "harbormaster")[0].name).toBe("Ysolde Varn");
  });
  it("tolerates one typo in longer words", () => {
    expect(matchEntities(index, "ysolda")[0].name).toBe("Ysolde Varn");
    expect(matchEntities(index, "goblni")[0].name).toBe("Goblin Warrens");
  });
  it("ignores case and accents and returns nothing for empty", () => {
    expect(matchEntities([e("Élodie")], "elo")[0].name).toBe("Élodie");
    expect(matchEntities(index, "  ")).toEqual([]);
  });
  it("boosts today's prep items", () => {
    const r = matchEntities(index, "bran", 5, new Set(["Captain Brann"]));
    expect(r[0].name).toBe("Captain Brann");
  });
  it("searches 2,000 entities in under 100 ms", () => {
    const big: SearchEntry[] = [];
    for (let i = 0; i < 2000; i++)
      big.push(e(`Entity ${i} ${["Ash", "Brine", "Cinder", "Dusk"][i % 4]}wood`, { aliases: [`Alias ${i}`], summary: "A fairly long summary line about this thing" }));
    const t0 = performance.now();
    for (const q of ["ash", "brine", "dusk wood", "entity 1999", "cindr"]) matchEntities(big, q);
    const per = (performance.now() - t0) / 5;
    expect(per).toBeLessThan(100);
  });
});

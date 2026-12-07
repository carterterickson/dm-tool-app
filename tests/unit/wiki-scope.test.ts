import { describe, expect, it } from "vitest";
import { campaignScopeIds, readScope, searchRows, wikiHref } from "@/features/wiki/scope";

describe("wiki scope", () => {
  it("falls back to the world scope without a campaign", () => {
    expect(readScope("campaign", false)).toBe("world");
    expect(readScope("campaign", true)).toBe("campaign");
    expect(readScope("everything", false)).toBe("everything");
    expect(readScope("nonsense", true)).toBe("world");
  });

  it("keeps campaign entries, met entries and one step of links", () => {
    const rows = [
      { id: "a", campaign_id: "c1" },
      { id: "b", campaign_id: null },
      { id: "c", campaign_id: null },
      { id: "d", campaign_id: null },
      { id: "e", campaign_id: "c2" },
    ];
    const ids = campaignScopeIds(rows, "c1", ["b"], [
      { source_id: "a", target_id: "c" },
      { source_id: "c", target_id: "d" },
      { source_id: "b", target_id: "gone" },
    ]);
    expect([...ids].sort()).toEqual(["a", "b", "c"]);
  });

  it("searches names, summaries, aliases and tags, name hits first", () => {
    const rows = [
      { name: "Harbor watch", summary: "Guards the docks", tags: [], aliases: [] },
      { name: "Old Brena", summary: "Runs the harbor inn", tags: ["tavern"], aliases: ["Bren"] },
      { name: "Mill", summary: "", tags: [], aliases: [] },
    ];
    expect(searchRows(rows, "harbor").map((r) => r.name)).toEqual(["Harbor watch", "Old Brena"]);
    expect(searchRows(rows, "bren tavern").map((r) => r.name)).toEqual(["Old Brena"]);
    expect(searchRows(rows, "  ")).toHaveLength(3);
  });

  it("builds links without empty values", () => {
    expect(wikiHref("/w/1/lore", { scope: "campaign", q: "", campaign: "c" })).toBe("/w/1/lore?scope=campaign&campaign=c");
    expect(wikiHref("/w/1/lore", {})).toBe("/w/1/lore");
  });
});

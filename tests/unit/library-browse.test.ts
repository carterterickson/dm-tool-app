// Library browse filters (T-12.11).
import { describe, expect, it } from "vitest";
import {
  formatCr,
  hrefWith,
  isBrowsing,
  rarityFilter,
  readFilters,
  readSel,
  selHref,
} from "@/features/library/browse";

describe("reading Library filters", () => {
  it("keeps only the filters that belong to the chosen type", () => {
    const f = readFilters({
      kind: "creature",
      crMin: "0.25",
      crMax: "5",
      level: "3",
      rarity: "rare",
    });
    expect(f).toMatchObject({
      kind: "creature",
      crMin: 0.25,
      crMax: 5,
      level: null,
      rarity: "",
    });
    expect(
      readFilters({ kind: "spell", level: "3", crMin: "2" }),
    ).toMatchObject({ level: 3, crMin: null });
  });

  it("drops values it doesn't know", () => {
    const f = readFilters({
      kind: "dragon",
      book: "x",
      crMin: "0.3",
      page: "-2",
      rarity: "mythic",
    });
    expect(f).toMatchObject({
      kind: "",
      book: "",
      crMin: null,
      page: 1,
      rarity: "",
    });
  });

  it("uses ranked search only for a plain text search", () => {
    expect(isBrowsing(readFilters({ q: "goblin" }))).toBe(false);
    expect(isBrowsing(readFilters({ q: "goblin", kind: "creature" }))).toBe(
      true,
    );
    expect(isBrowsing(readFilters({}))).toBe(true);
  });

  it("writes links that reset the page and drop empty values", () => {
    const f = readFilters({ kind: "creature", crMin: "1", page: "3" });
    expect(hrefWith(f, { crMax: 4 })).toBe(
      "/library?kind=creature&crMin=1&crMax=4",
    );
    expect(hrefWith(f, { kind: "" })).toBe("/library");
    expect(hrefWith(readFilters({}), {})).toBe("/library");
    expect(formatCr(0.125)).toBe("1/8");
  });
});

describe("rarityFilter", () => {
  // SQL ilike as a regex, for checking the patterns.
  const like = (p: string, s: string) =>
    new RegExp(
      `^${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`,
      "i",
    ).test(s);
  const matches = (r: string, s: string) =>
    [...rarityFilter(r).matchAll(/rarity\.ilike\.("[^"]*")/g)].some((m) =>
      like(JSON.parse(m[1]), s),
    );
  const multi = "uncommon (+1), rare (+2), or very rare (+3)";

  it("finds every variant of a multi-rarity item", () => {
    expect(matches("uncommon", multi)).toBe(true);
    expect(matches("rare", multi)).toBe(true);
    expect(matches("very rare", multi)).toBe(true);
    expect(matches("legendary", multi)).toBe(false);
  });

  it("does not confuse rare with very rare, or common with uncommon", () => {
    expect(matches("rare", "very rare")).toBe(false);
    expect(matches("common", "uncommon")).toBe(false);
    expect(matches("rare", "rare (+2)")).toBe(true);
  });
});

describe("selHref and readSel", () => {
  it("keeps filters and page and adds the selected entry", () => {
    const f = readFilters({ kind: "creature", page: "3" });
    const id = "83ab9cc0-2aad-4a1a-8356-e0de12a7748e";
    expect(selHref(f, id)).toBe(`/library?kind=creature&page=3&sel=${id}`);
    expect(selHref(readFilters({}), id)).toBe(`/library?sel=${id}`);
    expect(readSel({ sel: id })).toBe(id);
    expect(readSel({ sel: "nope" })).toBe("");
  });
});

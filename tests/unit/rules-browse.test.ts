import { describe, expect, it } from "vitest";
import { browseShelves, shelfAnchor, shelfGroups, shortRarity, type BrowseRow } from "@/features/players/rules-browse";

const row = (kind: string, name: string, extra: Partial<BrowseRow> = {}): BrowseRow => ({
  id: `${kind}-${name}`,
  kind,
  name,
  level: null,
  category: null,
  rarity: null,
  ...extra,
});

describe("rules browse (#480)", () => {
  it("puts spells under Cantrips then Level 1-9, A to Z inside", () => {
    const g = shelfGroups("spell", [
      row("spell", "Wish", { level: 9 }),
      row("spell", "Light", { level: 0 }),
      row("spell", "Shield", { level: 1 }),
      row("spell", "Bless", { level: 1 }),
    ]);
    expect(g.map((x) => x.label)).toEqual(["Cantrips", "Level 1", "Level 9"]);
    expect(g[1].items.map((i) => i.name)).toEqual(["Bless", "Shield"]);
  });

  it("folds equipment categories into readable groups in a set order", () => {
    const g = shelfGroups("equipment", [
      row("equipment", "Longsword", { category: "Martial Melee Weapons" }),
      row("equipment", "Club", { category: "Melee Weapons" }),
      row("equipment", "Rope", { category: "Adventuring Gear" }),
      row("equipment", "Lute", { category: "Musical Instruments" }),
      row("equipment", "Thing", { category: "Mystery" }),
    ]);
    expect(g.map((x) => x.label)).toEqual(["Adventuring gear", "Simple weapons", "Martial weapons", "Musical instruments", "Other gear"]);
  });

  it("shows magic item rarity, with long rarities read as varies", () => {
    expect(shortRarity("very rare")).toBe("very rare");
    expect(shortRarity("uncommon (+1), rare (+2), or very rare (+3)")).toBe("varies");
    expect(shortRarity("rarity varies")).toBe("varies");
    const g = shelfGroups("magic_item", [row("magic_item", "Bag of Holding", { category: "Wondrous Items", rarity: "uncommon" })]);
    expect(g[0]).toMatchObject({ label: "Wondrous items", items: [{ name: "Bag of Holding", meta: "uncommon" }] });
  });

  it("drops duplicate names and empty shelves, and counts what's left", () => {
    const shelves = browseShelves(
      [
        { kind: "condition", label: "Conditions" },
        { kind: "feat", label: "Feats" },
      ],
      [row("condition", "Prone"), { ...row("condition", "prone"), id: "dup" }, row("condition", "Grappled")],
    );
    expect(shelves).toHaveLength(1);
    expect(shelves[0]).toMatchObject({ label: "Conditions", count: 2 });
    expect(shelves[0].groups).toHaveLength(1);
  });

  it("makes safe anchors", () => {
    expect(shelfAnchor("spell")).toBe("shelf-spell");
    expect(shelfAnchor("equipment", "Adventuring gear")).toBe("shelf-equipment-adventuring-gear");
  });
});

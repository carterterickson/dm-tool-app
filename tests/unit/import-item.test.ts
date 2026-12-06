// Magic item entries read from a page. Homebrew items only: no book text in the repo.
import { describe, expect, it } from "vitest";
import { findEntriesOnPage } from "@/features/library/auto-import";
import type { LayerItem } from "@/features/library/layer-text";
import { isItemTypeLine, parseItem } from "@/features/library/parse-item";
import { reviewItem, toItemReference } from "@/features/library/review-item";

const LANTERN = `LANTERN OF QUIET
STARS
Wondrous Item, Uncommon (Requires Attunement
by a Wizard)
While lit, this lantern sheds Dim Light in a 20-foot
radius. As a Magic action, you can make each creature
in the light take 148 Radiant damage.`;

describe("reading a magic item", () => {
  it("reads a wrapped name, the type line and who can attune", () => {
    const { item, flags } = parseItem(LANTERN);
    expect(flags).toEqual([]);
    expect(item.name).toBe("Lantern of Quiet Stars");
    expect(item.category).toBe("Wondrous Item");
    expect(item.rarity).toBe("Uncommon");
    expect(item.attunement).toBe(true);
    expect(item.attunement_by).toBe("by a Wizard");
  });

  it("reads a bracketed type and a graded rarity that wraps", () => {
    const { item } = parseItem(
      "MOON BLADE\nWeapon (Any Sword), Uncommon (+1), Rare (+2),\nor Very Rare (+3)\nYou have a bonus to attack rolls.",
    );
    expect(item.category).toBe("Weapon (Any Sword)");
    expect(item.rarity).toBe("Uncommon (+1), Rare (+2), or Very Rare (+3)");
    expect(item.description).toBe("You have a bonus to attack rolls.");
  });

  it("knows a type line from prose", () => {
    expect(isItemTypeLine("Armor (Plate Armor), Legendary")).toBe(true);
    expect(isItemTypeLine("Armor (Any Medium or Heavy),")).toBe(true);
    expect(isItemTypeLine("2 ondrous Item, Rare")).toBe(true);
    expect(
      isItemTypeLine("You gain a bonus to Armor Class, rare as it is."),
    ).toBe(false);
  });

  it("finds items on a page, with a name that wraps", () => {
    const at = (str: string, i: number): LayerItem => ({
      str,
      x: 0.07,
      y: 0.1 + i * 0.015,
      w: 0.35,
      h: 0.012,
    });
    const lines = LANTERN.split("\n");
    const { entries } = findEntriesOnPage(lines.map(at), "item");
    expect(entries.map((e) => e.name)).toEqual(["LANTERN OF QUIET STARS"]);
  });
});

describe("reviewing a magic item", () => {
  it("repairs a garbled die and checks the SRD copy", () => {
    const r = reviewItem(LANTERN, {
      reference: toItemReference(
        {
          name: "Lantern of Quiet Stars",
          rarity: { name: "Rare" },
          attunement: true,
          desc: "Wondrous Item  \n While lit, this lantern sheds Dim Light in a 20-foot radius. As a Magic action, you can make each creature in the light take 1d8 Radiant damage.",
        },
        "the test SRD",
      ),
      knownNames: ["Lantern of Quiet Stars"],
    });
    expect(r.item.name).toBe("Lantern of Quiet Stars");
    expect(r.item.description).toContain("take 1d8 Radiant damage");
    expect(r.issues.map((i) => i.message)).toEqual([
      'Rarity reads "Uncommon"; the test SRD prints "Rare".',
    ]);
    const pick = reviewItem(LANTERN, {
      reference: toItemReference(
        {
          name: "Lantern of Quiet Stars",
          rarity: { name: "Rare" },
          attunement: true,
          desc: "Wondrous Item  \n x",
        },
        "the test SRD",
      ),
      chosen: { 'Rarity reads "Uncommon"; the test SRD prints "Rare".': 0 },
    });
    expect(pick.item.rarity).toBe("Rare");
  });
});

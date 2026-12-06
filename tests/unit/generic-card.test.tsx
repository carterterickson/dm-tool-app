import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { toGenericCard, usesEntry } from "@/features/compendium/entry";
import { CompendiumEntryView } from "@/features/compendium/entry-cards";

afterEach(cleanup);

describe("toGenericCard", () => {
  it("pulls cost, weight and text from equipment", () => {
    const g = toGenericCard({
      name: "Glow Rope",
      cost: { quantity: 2, unit: "gp" },
      weight: 5,
      desc: ["A rope that glows.", "It sheds dim light."],
    });
    expect(g.facts).toEqual([
      ["Cost", "2 gp"],
      ["Weight", "5 lb."],
    ]);
    expect(g.description).toBe("A rope that glows.\nIt sheds dim light.");
  });

  it("reads a feat's prerequisite and repeatable flag", () => {
    const g = toGenericCard({
      name: "Lantern Heart",
      prerequisites: { minimum_level: 4 },
      repeatable: "No",
      description: "You always know where the nearest light is.",
    });
    expect(g.facts).toContainEqual(["Prerequisite", "Level 4+"]);
    expect(g.facts).toContainEqual(["Repeatable", "No"]);
  });

  it("names objects and lists", () => {
    const g = toGenericCard({
      size: { name: "Medium" },
      traits: [{ name: "Darkvision" }, "Glow"],
    });
    expect(g.facts).toEqual([
      ["Size", "Medium"],
      ["Traits", "Darkvision, Glow"],
    ]);
  });
});

describe("CompendiumEntryView for a rule", () => {
  it("renders text, not a stat block", () => {
    render(
      <CompendiumEntryView
        e={{
          id: "x",
          kind: "condition",
          name: "Glimmered",
          summary: "",
          source: "Homebrew",
          data: {
            name: "Glimmered",
            description: "You shed **bright** light.",
          },
        }}
      />,
    );
    expect(
      screen.getByRole("region", { name: "Condition: Glimmered" }),
    ).toBeTruthy();
    expect(screen.getByText("bright").tagName).toBe("STRONG");
    expect(screen.getByText("Homebrew")).toBeTruthy();
  });
});

describe("usesEntry (wiki backlinks)", () => {
  const lance = {
    id: "00000000-0000-4000-8000-0000000000a1",
    kind: "spell" as const,
    name: "Ember Lance",
  };

  it("finds a Library mention by id", () => {
    expect(
      usesEntry(lance, [`Cultists carry @[Ember Lance](lib:${lance.id}).`]),
    ).toBe(true);
  });

  it("accepts the spacing the embed parser accepts", () => {
    expect(usesEntry(lance, ["Intro\n[[spell: Ember Lance ]]\nmore"])).toBe(
      true,
    );
    expect(usesEntry(lance, ["[[SPELL:ember lance]]"])).toBe(true);
  });

  it("ignores another kind, another name, or an inline embed", () => {
    expect(usesEntry(lance, ["[[item:Ember Lance]]"])).toBe(false);
    expect(usesEntry(lance, ["[[spell:Ember Lances]]"])).toBe(false);
    expect(usesEntry(lance, ["See [[spell:Ember Lance]] too."])).toBe(false);
  });

  it("finds an encounter's monster line", () => {
    const wight = {
      id: "00000000-0000-4000-8000-0000000000c1",
      kind: "creature" as const,
      name: "Ash Wight",
    };
    expect(usesEntry(wight, [`2 × Ash Wight @lib:${wight.id} (CR 3)`])).toBe(
      true,
    );
  });
});

describe("equipment and species facts", () => {
  it("shows a weapon's damage, properties and mastery before cost", () => {
    const g = toGenericCard({
      name: "Longsword",
      cost: { unit: "gp", quantity: 15 },
      weight: 3,
      damage: { damage_dice: "1d8", damage_type: { name: "Slashing" } },
      two_handed_damage: { damage_dice: "1d10", damage_type: { name: "Slashing" } },
      properties: [{ name: "Versatile" }],
      mastery: { name: "Sap" },
      equipment_categories: [{ name: "Martial Melee Weapons" }, { name: "Weapons" }],
    });
    expect(g.facts.map(([k]) => k)).toEqual(["Category", "Damage", "Two-handed", "Properties", "Mastery", "Cost", "Weight"]);
    expect(Object.fromEntries(g.facts).Damage).toBe("1d8 slashing");
  });
  it("shows armor class, strength and stealth for armor", () => {
    const f = Object.fromEntries(
      toGenericCard({
        name: "Plate Armor",
        armor_class: { base: 18, dex_bonus: false },
        str_minimum: 15,
        stealth_disadvantage: true,
        equipment_categories: [{ name: "Armor" }],
      }).facts,
    );
    expect(f["Armor class"]).toBe("18");
    expect(f.Strength).toBe("15 needed");
    expect(f.Stealth).toBe("Disadvantage");
  });
  it("lists a species' subspecies", () => {
    const f = Object.fromEntries(toGenericCard({ name: "Elf", subspecies: [{ name: "Elven Lineage: Drow" }, { name: "Elven Lineage: High Elf" }] }).facts);
    expect(f.Subspecies).toBe("Drow, High Elf");
  });
});

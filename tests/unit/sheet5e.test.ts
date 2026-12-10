import { describe, expect, it } from "vitest";
import { derive, legacyStats, profBonus, readSheet } from "@/features/players/sheet5e/derive";

const mira = readSheet({
  species: "tiefling",
  sub: "fiendish-legacy-infernal",
  cls: "warlock",
  level: 3,
  subclass: "fiend-patron",
  background: "sage",
  scores: { str: 8, dex: 14, con: 14, int: 12, wis: 10, cha: 17 },
  skills: { Deception: 1, Intimidation: 1 },
  armor: "Leather Armor",
  attacks: [
    { name: "Dagger", ability: "dex", prof: true, dice: "1d4", type: "piercing", range: "20/60", notes: "" },
    { name: "Eldritch Blast", ability: "spell", prof: true, dice: "1d10", type: "force", range: "120 ft", notes: "" },
  ],
});

describe("5e 2024 sheet math (card #493)", () => {
  const d = derive(mira);

  it("follows class, species, background and scores", () => {
    expect(d.pb).toBe(2);
    expect(d.ac).toBe(13);
    expect(d.acFrom).toBe("Leather Armor");
    expect(d.hpMax).toBe(24);
    expect(d.init).toBe(2);
    expect(d.speed).toBe(30);
    expect(d.darkvision).toBe(60);
    expect(d.saves.wis).toEqual({ bonus: 2, prof: true });
    expect(d.saves.cha).toEqual({ bonus: 5, prof: true });
    expect(d.saves.str).toEqual({ bonus: -1, prof: false });
    expect(d.skills.find((s) => s.name === "Arcana")).toMatchObject({ bonus: 3, prof: 1, source: "Sage" });
    expect(d.skills.find((s) => s.name === "Deception")).toMatchObject({ bonus: 5, source: "Warlock" });
    expect(d.passive).toEqual({ perception: 10, insight: 10, investigation: 11 });
    expect(d.spell).toEqual({ ability: "cha", dc: 13, attack: 5 });
    expect(d.slots.slice(0, 2)).toEqual([0, 2]);
    expect(d.pact).toBe(true);
  });

  it("lists features and species spells up to the character's level", () => {
    const names = d.features.flatMap((g) => g.items.map((i) => i.name));
    expect(names).toEqual(expect.arrayContaining(["Pact Magic", "Magical Cunning", "Dark One's Blessing", "Fiendish Legacy", "Magic Initiate"]));
    expect(names).not.toContain("Dark One's Own Luck");
    expect(d.autoSpells.map((s) => s.name)).toEqual(expect.arrayContaining(["Fire Bolt", "Hellish Rebuke", "Thaumaturgy"]));
    expect(d.autoSpells.map((s) => s.name)).not.toContain("Darkness");
  });

  it("works out attacks with the right ability", () => {
    expect(d.attacks[0]).toMatchObject({ bonus: 4, damage: "1d4 + 2 piercing" });
    expect(d.attacks[1]).toMatchObject({ bonus: 5, damage: "1d10 force" });
  });

  it("lets a player set a number by hand", () => {
    const h = derive({ ...mira, set: { ac: "16", hp_max: "30" } });
    expect(h.ac).toBe(16);
    expect(h.acFrom).toBe("Set by hand");
    expect(h.hpMax).toBe(30);
  });

  it("knows Unarmored Defense, shields and Dwarven Toughness", () => {
    const barb = derive(readSheet({ cls: "barbarian", level: 1, species: "dwarf", scores: { str: 16, dex: 14, con: 16, int: 8, wis: 10, cha: 8 }, shield: true }));
    expect(barb.ac).toBe(10 + 2 + 3 + 2);
    expect(barb.hpMax).toBe(12 + 3 + 1);
  });

  it("proficiency bonus by level", () => {
    expect([1, 4, 5, 9, 13, 17, 20].map(profBonus)).toEqual([2, 2, 3, 4, 5, 6, 6]);
  });

  it("writes the flat stats the party strip and initiative read", () => {
    expect(legacyStats(mira, d)).toEqual({
      class: "Warlock", level: "3", species: "Tiefling", ac: "13", hp_max: "24", speed: "30", init: "2", passive: "10", passive_insight: String(d.passive.insight), passive_investigation: String(d.passive.investigation),
      saves: "Str -1, Dex +2, Con +2, Int +1, Wis +2, Cha +5", slots: { "2": "2" },
    });
  });

  it("reads junk safely", () => {
    const s = readSheet({ level: 99, scores: "x", skills: { Arcana: 7 }, hp: "abc" });
    expect(s.level).toBe(1);
    expect(s.scores.str).toBe(10);
    expect(s.hp).toBeNull();
  });
});

// Spell entries read from a page. Homebrew spells only: no book text in the repo.
import { describe, expect, it } from "vitest";
import {
  checkSpell,
  fixDice,
  parseSpell,
  splitSpells,
} from "@/features/library/parse-spell";
import { reviewSpell, toSpellReference } from "@/features/library/review-spell";

const EMBER = `EMBER LANCE
Level 2 Evocation (Sorcerer, Warlock,
Wizard)
Casting Time: Bonus Action, which you take immedi-
ately after hitting a creature with a weapon
Range: 60 feet
Components: V, S, M (a sliver of
charcoal)
Duration: Instantaneous
A lance of embers strikes one creature you can see
within range. It takes 3d6 Fire damage, and a creature
reduced to O Hit Points crumbles to ash.
Using a Higher-Level Spell Slot. The damage increases
by 148 for each spell slot level above 2.`;

describe("reading a spell", () => {
  it("reads the header, a wrapped class list and a split word", () => {
    const { spell, flags } = parseSpell(EMBER);
    expect(flags).toEqual([]);
    expect(spell.name).toBe("Ember Lance");
    expect(spell.level).toBe(2);
    expect(spell.school).toBe("Evocation");
    expect(spell.classes).toEqual(["Sorcerer", "Warlock", "Wizard"]);
    expect(spell.casting_time).toBe(
      "Bonus Action, which you take immediately after hitting a creature with a weapon",
    );
    expect(spell.components).toEqual(["V", "S", "M"]);
    expect(spell.material).toBe("a sliver of charcoal");
    expect(spell.description).toContain("reduced to 0 Hit Points");
  });

  it("stops at the next spell and says so", () => {
    const { spell, flags } = parseSpell(
      `${EMBER}\nFROST NEEDLE\nEvocation Cantrip (Wizard)\nCasting Time: Action\nRange: 30 feet\nComponents: V\nDuration: Instantaneous\nA needle of ice.`,
    );
    expect(spell.higher_level).not.toContain("FROST");
    expect(flags.map((f) => f.message)).toEqual([
      "Another spell (Frost Needle) starts after this one; only the first was read.",
    ]);
  });

  it("cuts a column into spells", () => {
    const parts = splitSpells(
      `the end of a spell from the page before.\n${EMBER}\nFROST NEEDLE\nEvocation Cantrip (Wizard)\nCasting Time: Action`,
    );
    expect(parts.map((p) => p.split("\n")[0])).toEqual([
      "EMBER LANCE",
      "FROST NEEDLE",
    ]);
  });
});

describe("garbled dice", () => {
  it("fixes a die whose d was read as a digit, and one with letters for digits", () => {
    const r = fixDice(
      "The damage increases by 148 for each slot. It takes ldlO Cold damage.",
    );
    expect(r.text).toBe(
      "The damage increases by 1d8 for each slot. It takes 1d10 Cold damage.",
    );
    expect(r.unsure).toEqual([]);
  });

  it("takes the die from another read of the same words", () => {
    const r = fixDice("It takes 3:0 Fire damage.", [
      "It takes 3d6 Fire damage.",
    ]);
    expect(r.text).toBe("It takes 3d6 Fire damage.");
  });

  it("leaves words and plain numbers alone, and flags what it can't fix", () => {
    expect(
      fixDice("It takes 10 Fire damage. Each creature takes no damage.").unsure,
    ).toEqual([]);
    const s = parseSpell(EMBER).spell;
    s.description = "It takes 3:0 Fire damage.";
    expect(checkSpell(s).map((i) => i.message)).toContain(
      '"3:0" should be a die (like 2d6) but is unreadable.',
    );
  });

  it("review fixes the die and tells the DM", () => {
    const r = reviewSpell(EMBER);
    expect(r.spell.higher_level).toContain("increases by 1d8 for each");
    expect(r.fixes.map((f) => f.message)).toContain('A die "148" read as 1d8.');
  });
});

describe("another printing of the spell", () => {
  const srd = toSpellReference(
    {
      name: "Ember Lance",
      level: 2,
      school: { name: "Evocation" },
      classes: [{ name: "Sorcerer" }, { name: "Warlock" }, { name: "Wizard" }],
      casting_time:
        "Bonus Action, which you take immediately after hitting a creature with a weapon",
      ritual: false,
      range: "90 feet",
      components: ["V", "S", "M"],
      material: "a sliver of charcoal",
      duration: "Instantaneous",
      concentration: false,
      description:
        "A lance of embers strikes one creature you can see within range. It takes 4d6 Fire damage, and a creature reduced to 0 Hit Points crumbles to ash.\n Using a Higher-Level Spell Slot. The damage increases by 1d8 for each spell slot level above 2.",
    },
    "the test SRD",
  );

  it("offers the other printing where a clean read differs", () => {
    const r = reviewSpell(EMBER, { reference: srd });
    const msgs = r.issues.map((i) => i.message);
    expect(msgs).toContain(
      'Range reads "60 feet"; the test SRD prints "90 feet".',
    );
    expect(msgs).toContain(
      "The numbers in the text differ from the test SRD's copy.",
    );
  });

  it("applies the DM's pick", () => {
    const first = reviewSpell(EMBER, { reference: srd });
    const text = first.issues.find((i) =>
      /numbers in the text/.test(i.message),
    )!;
    const r = reviewSpell(EMBER, {
      reference: srd,
      chosen: { [text.message]: 0 },
    });
    expect(r.spell.description).toContain("4d6 Fire damage");
    expect(r.issues.map((i) => i.message)).not.toContain(text.message);
  });

  it("says nothing when the printings agree", () => {
    const same = toSpellReference(
      {
        ...{
          name: "Ember Lance",
          level: 2,
          school: { name: "Evocation" },
          classes: [
            { name: "Sorcerer" },
            { name: "Warlock" },
            { name: "Wizard" },
          ],
          casting_time:
            "Bonus Action, which you take immediately after hitting a creature with a weapon",
          range: "60 feet",
          components: ["V", "S", "M"],
          material: "a sliver of charcoal",
          duration: "Instantaneous",
        },
        description:
          "A lance of embers strikes one creature you can see within range. It takes 3d6 Fire damage, and a creature reduced to 0 Hit Points crumbles to ash.",
        higher_level:
          "Using a Higher-Level Spell Slot. The damage increases by 1d8 for each spell slot level above 2.",
      },
      "the test SRD",
    );
    expect(reviewSpell(EMBER, { reference: same }).issues).toEqual([]);
  });
});

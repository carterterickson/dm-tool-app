// The older (2014) stat block layout, the second read (PDF text layer or a sharper OCR
// pass), the fixes the math proves, and the one-tap choices. Built on homebrew blocks.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { linesInBox } from "@/features/library/layer-text";
import { parseStatBlock } from "@/features/library/parse-statblock";
import { review } from "@/features/library/review";
import type { Reference } from "@/features/library/reference";

const lurker = readFileSync(
  join(__dirname, "fixtures", "homebrew-bog-lurker-2014.txt"),
  "utf8",
);
const wyrmling = readFileSync(
  join(__dirname, "fixtures", "ocr-black-dragon-wyrmling.txt"),
  "utf8",
);

describe("2014 layout", () => {
  it("reads every field of a clean block, with nothing to check", () => {
    const r = review(lurker);
    const m = r.monster;
    expect(m.format).toBe("2014");
    expect([m.armor_class[0].value, m.hit_points, m.hit_dice]).toEqual([
      14,
      39,
      "6d8+12",
    ]);
    expect([m.strength, m.dexterity, m.constitution]).toEqual([16, 12, 14]);
    expect([m.intelligence, m.wisdom, m.charisma]).toEqual([7, 13, 6]);
    expect(m.saving_throws).toEqual({ con: 4, wis: 3 });
    expect(m.damage_resistances).toEqual([
      "cold",
      "bludgeoning, piercing, and slashing from nonmagical attacks",
    ]);
    expect(m.condition_immunities).toEqual(["frightened"]);
    expect([m.challenge_rating, m.xp, m.proficiency_bonus]).toEqual([
      2, 450, 2,
    ]);
    expect(m.special_abilities.map((a) => a.name)).toEqual([
      "Amphibious",
      "Mud Camouflage",
    ]);
    expect(m.actions.map((a) => a.name)).toEqual([
      "Multiattack",
      "Bite",
      "Claws",
    ]);
    expect(m.reactions.map((a) => a.name)).toEqual(["Slip Away"]);
    // No initiative or PB in 2014 blocks, and that is not an issue.
    expect(r.issues).toEqual([]);
  });

  it("reads 'Proficiency Bonus' printed beside Challenge", () => {
    const m = parseStatBlock(
      lurker.replace(
        "Challenge 2 (450 XP)",
        "Challenge 2 (450 XP) Proficiency Bonus +2",
      ),
    ).monster;
    expect(m.proficiency_bonus).toBe(2);
  });

  it("splits OCR-mangled 'score (mod)' pairs and lets the math check them", () => {
    // "(+" read as "4" and brackets dropped: "1442)" is "14 (+2)".
    const m = parseStatBlock(
      lurker.replace("14 (+2) 7 (-2)", "1442) 7(-2)"),
    ).monster;
    expect(m.constitution).toBe(14);
    expect(m.intelligence).toBe(7);
  });

  it("refuses a pair the modifier doesn't confirm", () => {
    const r = review(lurker.replace("14 (+2) 7 (-2)", "14 (+5) 7 (-2)"));
    expect(r.monster.constitution).toBeNull();
    expect(r.issues.some((i) => i.field === "constitution")).toBe(true);
  });

  it("reads spaced small-caps headings from a text layer", () => {
    const m = parseStatBlock(
      lurker
        .replace("ACTIONS", "A CTIO N S")
        .replace("REACTIONS", "R EACTIONS"),
    ).monster;
    expect(m.actions).toHaveLength(3);
    expect(m.reactions).toHaveLength(1);
  });

  it("starts an entry whose name OCR lowercased", () => {
    const m = parseStatBlock(
      lurker.replace("Claws. Melee", "claws. Melee"),
    ).monster;
    expect(m.actions.map((a) => a.name)).toEqual([
      "Multiattack",
      "Bite",
      "Claws",
    ]);
  });

  it("reads 'l' as 1 only where a number must stand", () => {
    const m = parseStatBlock(
      lurker.replace("(1d8 + 3)", "(ld8 + 3)").replace("6d8 + 12", "6d8 + l2"),
    ).monster;
    expect(m.actions[1].desc).toContain("7 (1d8 + 3)");
    expect(m.hit_dice).toBe("6d8+12");
  });

  it("flags a 2014 Multiattack that names a missing attack", () => {
    const r = review(lurker.replace("its\nclaws.", "its\ntail."));
    expect(
      r.issues.some((i) => /Multiattack uses "tail"/.test(i.message)),
    ).toBe(true);
  });

  it("keeps a trait after a spell list that ends without a period", () => {
    const m = parseStatBlock(
      lurker.replace(
        "Amphibious. The lurker can breathe air and water.",
        "Innate Spellcasting. The lurker can cast:\n1/day each: fog cloud, darkness\nAmphibious. The lurker can breathe air and water.",
      ),
    ).monster;
    expect(m.special_abilities.map((a) => a.name)).toEqual([
      "Innate Spellcasting",
      "Amphibious",
      "Mud Camouflage",
    ]);
  });

  it("isn't fooled by rules text that wraps onto 'Hit Points'", () => {
    const m = parseStatBlock(
      wyrmling.replace(
        "Acid damage. |",
        "Acid damage, and it regains\nHit Points equal to half the damage. |",
      ),
    ).monster;
    expect(m.format).toBeUndefined();
  });
});

describe("second read", () => {
  // OCR misread the AC and two scores; the PDF's text layer has them right.
  const ocr = lurker
    .replace("Armor Class 14", "Armor Class 1A")
    .replace("16 (+3) 12 (+1)", "1G (+3) 1Z (+?)");

  it("takes a value the OCR couldn't read from the text layer, and says so", () => {
    const r = review(ocr, { layerText: lurker });
    expect(r.usedLayer).toBe(true);
    expect(r.monster.armor_class[0].value).toBe(14);
    expect([r.monster.strength, r.monster.dexterity]).toEqual([16, 12]);
    expect(r.issues).toEqual([]);
    expect(r.fixes.some((f) => /text layer was used/.test(f.message))).toBe(
      true,
    );
  });

  it("ignores a text layer that reads another creature or garbage", () => {
    const r = review(ocr, { layerText: "Qx zz 14\nlorem ipsum" });
    expect(r.usedLayer).toBe(false);
    expect(r.issues.some((i) => i.field === "armor_class")).toBe(true);
  });

  it("asks when both reads are clean but disagree", () => {
    const layer = lurker
      .replace("Hit Points 39 (6d8 + 12)", "Hit Points 39 (6d8 + 12)")
      .replace("Speed 30 ft., swim 30 ft.", "Speed 30 ft., swim 20 ft.");
    const r = review(lurker, { layerText: layer });
    const c = r.issues.find((i) => /disagree/.test(i.message));
    expect(c?.fixOnly).toBe(true);
    expect(c?.choices?.map((x) => x.label)).toHaveLength(2);
    const picked = review(lurker, {
      layerText: layer,
      chosen: { [c!.message]: 1 },
    });
    expect(picked.monster.speed.swim).toBe("20 ft.");
    expect(picked.issues).toEqual([]);
  });

  it("builds layer lines from positioned words in reading order", () => {
    const w = (str: string, x: number, y: number) => ({
      str,
      x,
      y,
      w: 0.05,
      h: 0.01,
    });
    const text = linesInBox(
      [w("DEX", 0.2, 0.1), w("STR", 0.1, 0.101), w("outside", 0.9, 0.9)],
      { x: 0, y: 0, w: 0.5, h: 0.5 },
    );
    expect(text).toBe("STR DEX");
  });
});

describe("fixes the math proves", () => {
  it("fills unreadable XP when CR and PB agree", () => {
    const r = review(wyrmling.replace("XP 450", "XP 4S#"));
    expect(r.monster.xp).toBe(450);
    expect(r.fixes.some((f) => /XP filled in as 450/.test(f.message))).toBe(
      true,
    );
  });

  it("leaves a cleanly printed XP that breaks the table, with a button", () => {
    const r = review(wyrmling.replace("XP 450", "XP 400"));
    expect(r.monster.xp).toBe(400);
    const i = r.issues.find((x) => x.field === "xp");
    expect(i?.choices?.[0].label).toBe("450 XP");
  });

  it("fills unreadable hit dice from HP, size and CON", () => {
    const r = review(lurker.replace("(6d8 + 12)", "(6dB + l2Z)"));
    expect(r.monster.hit_dice).toBe("6d8+12");
  });

  it("fills a garbled initiative score from its modifier", () => {
    const r = review(
      wyrmling.replace(/Initiative \+4 \(14\)/, "Initiative +4 (1A)"),
    );
    expect(r.monster.initiative).toEqual({ modifier: 4, score: 14 });
    expect(r.fixes.some((f) => f.field === "initiative")).toBe(true);
  });

  it("corrects a creature type to the one close match", () => {
    const r = review(lurker.replace("monstrosity", "manstrosity"));
    expect(r.monster.type).toBe("monstrosity");
  });

  it("offers both readings of a save whose digit OCR lost", () => {
    const r = review(wyrmling.replace("Con13 +1 +1", "Con13 +1 +"));
    const i = r.issues.find((x) => /CON save/.test(x.message));
    expect(i?.choices?.map((c) => c.label)).toEqual([
      "CON save +1 (not proficient)",
      "CON save +3 (proficient)",
    ]);
    const picked = review(wyrmling.replace("Con13 +1 +1", "Con13 +1 +"), {
      chosen: { [i!.message]: 1 },
    });
    expect(picked.monster.saving_throws.con).toBe(3);
    expect(picked.issues.some((x) => /CON save/.test(x.message))).toBe(false);
  });
});

describe("settling two reads without asking", () => {
  it("keeps the read whose entries aren't broken", () => {
    // The layer missed the ACTIONS heading, so its traits swallow the actions.
    const layer = lurker.replace("ACTIONS\n", "");
    const r = review(lurker, { layerText: layer });
    expect(r.monster.special_abilities.map((a) => a.name)).toEqual([
      "Amphibious",
      "Mud Camouflage",
    ]);
    expect(r.issues).toEqual([]);
  });

  it("takes each entry's text from the read whose numbers add up", () => {
    const ocr = lurker.replace("Hit: 7 (1d8 + 3)", "Hit: 7 (1d8 + 8)");
    const r = review(ocr, { layerText: lurker });
    expect(r.monster.actions[1].desc).toContain("7 (1d8 + 3)");
    expect(r.issues).toEqual([]);
  });

  it("uses the read that passes the math when the other fails it", () => {
    const layer = lurker.replace("(6d8 + 12)", "(68 + 12)");
    const r = review(lurker, { layerText: layer });
    expect(r.monster.hit_dice).toBe("6d8+12");
    expect(r.issues).toEqual([]);
  });

  it("ignores a text layer from another printing", () => {
    // Two values read cleanly by both, and different: the layer is older text.
    const layer = lurker
      .replace("Hit Points 39 (6d8 + 12)", "Hit Points 45 (7d8 + 14)")
      .replace("Speed 30 ft., swim 30 ft.", "Speed 30 ft., swim 20 ft.");
    const r = review(lurker, { layerText: layer });
    expect(r.usedLayer).toBe(false);
    expect(r.monster.hit_points).toBe(39);
    expect(r.issues).toEqual([]);
  });

  it("lets a sharper third read settle a disagreement", () => {
    const layer = lurker.replace("swim 30 ft.", "swim 20 ft.");
    const r = review(lurker, { layerText: layer, sharpText: lurker });
    expect(r.monster.speed.swim).toBe("30 ft.");
    expect(r.issues).toEqual([]);
    expect(r.fixes.some((f) => /third read/.test(f.message))).toBe(true);
  });

  it("reads 'reach S ft.' as 5 and a dash after Languages as none", () => {
    const m = parseStatBlock(
      lurker
        .replace("Languages understands Common but can't speak", "Languages-")
        .replace("+5 to hit, reach 5 ft.", "+5 to hit, reach S ft."),
    ).monster;
    expect(m.languages).toBe("—");
    expect(m.actions[1].desc).toContain("reach 5 ft.");
  });
});

describe("names", () => {
  it("joins a small-caps name read as split words", () => {
    const m = parseStatBlock(
      lurker.replace("BOG LURKER", "B OG L URKER"),
    ).monster;
    expect(m.name).toBe("Bog Lurker");
  });

  it("fixes a name letter the block's own text spells differently", () => {
    const r = review(lurker.replace("BOG LURKER", "BOG LURKFR"));
    expect(r.monster.name).toBe("Bog Lurker");
    expect(r.fixes.some((f) => f.field === "name")).toBe(true);
  });
});

describe("2024 ability table misreads", () => {
  it("reads a modifier that lost its sign from the score", () => {
    const r = review(wyrmling.replace("INT 10 +0 +0", "INT 7 2 -2"));
    expect(r.monster.intelligence).toBe(7);
    expect(r.issues.filter((i) => i.field === "intelligence")).toEqual([]);
  });

  it("offers the scores a modifier allows, and nothing that only repeats it", () => {
    const r = review(wyrmling.replace("INT 10 +0 +0", "INTS +0 +0"));
    const flags = r.issues.filter((i) => i.field === "intelligence");
    expect(flags).toHaveLength(1);
    expect(flags[0].choices?.map((c) => c.label)).toEqual(["INT 10", "INT 11"]);
  });

  it("offers AC readings for an AC printed into its label", () => {
    const r = review(wyrmling.replace("AC17 Initiative", "ACT Initiative"));
    const i = r.issues.filter((x) => x.field === "armor_class");
    expect(i).toHaveLength(1);
    expect(i[0].choices?.map((c) => c.label)).toEqual([
      "AC 7",
      "AC 11",
      "AC 17",
    ]);
  });
});

describe("another printing of the creature", () => {
  const ref = (over: Partial<Reference> = {}): Reference => ({
    source: "the SRD",
    name: "Black Dragon Wyrmling",
    edition: "2024",
    armor_class: 17,
    hit_points: 33,
    hit_dice: "6d8+6",
    strength: 15,
    dexterity: 14,
    constitution: 13,
    intelligence: 10,
    wisdom: 11,
    charisma: 13,
    challenge_rating: 2,
    xp: 450,
    ...over,
  });

  it("picks the candidate the reference prints", () => {
    const r = review(wyrmling.replace("AC17 Initiative", "ACT Initiative"), {
      reference: ref(),
    });
    expect(r.monster.armor_class[0].value).toBe(17);
    expect(r.issues.filter((i) => i.field === "armor_class")).toEqual([]);
    expect(r.fixes.some((f) => /the SRD prints AC 17/.test(f.message))).toBe(
      true,
    );
  });

  it("questions a clean value the reference disagrees with", () => {
    const r = review(wyrmling, { reference: ref({ hit_points: 44 }) });
    const i = r.issues.find((x) => x.field === "hit_points");
    expect(i?.choices?.map((c) => c.label)).toEqual([
      "HP 33 (as read)",
      "HP 44 (the SRD)",
    ]);
  });

  it("ignores a reference for another creature", () => {
    const r = review(wyrmling, {
      reference: ref({ name: "Ogre", hit_points: 59 }),
    });
    expect(r.issues.some((i) => /SRD/.test(i.message))).toBe(false);
  });
});

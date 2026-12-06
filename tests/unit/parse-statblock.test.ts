import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  cleanLine,
  parseCr,
  parseStatBlock,
  readSigned,
} from "@/features/library/parse-statblock";

const fixture = (name: string) =>
  readFileSync(join(__dirname, "fixtures", name), "utf8");

describe("parseStatBlock on real OCR output (SRD 5.2.1 Black Dragon Wyrmling)", () => {
  const { monster: m, warnings } = parseStatBlock(
    fixture("ocr-black-dragon-wyrmling.txt"),
  );

  it("reads the header", () => {
    expect(m.name).toBe("Black Dragon Wyrmling");
    expect(m.size).toBe("Medium");
    expect(m.type).toBe("dragon (chromatic)");
    expect(m.alignment).toBe("chaotic evil");
    expect(m.armor_class).toEqual([{ value: 17 }]);
    expect(m.initiative).toEqual({ modifier: 4, score: 14 });
    expect(m.hit_points).toBe(33);
    expect(m.hit_dice).toBe("6d8+6");
    expect(m.speed).toEqual({ walk: "30 ft.", fly: "60 ft.", swim: "30 ft." });
  });

  it("matches the SRD numbers", () => {
    expect([m.strength, m.dexterity, m.constitution]).toEqual([15, 14, 13]);
    expect([m.intelligence, m.wisdom, m.charisma]).toEqual([10, 11, 13]);
    expect(m.saving_throws).toEqual({ dex: 4, wis: 2 });
    expect(m.skills).toEqual({ perception: 4, stealth: 4 });
    expect(m.damage_immunities).toEqual(["acid"]);
    expect(m.senses).toEqual({
      blindsight: "10 ft.",
      darkvision: "60 ft.",
      passive_perception: 14,
    });
    expect(m.languages).toBe("Draconic");
    expect(m.challenge_rating).toBe(2);
    expect(m.xp).toBe(450);
    expect(m.proficiency_bonus).toBe(2);
  });

  it("reads traits and actions, joining wrapped lines", () => {
    expect(m.special_abilities.map((a) => a.name)).toEqual(["Amphibious"]);
    expect(m.actions.map((a) => a.name)).toEqual([
      "Multiattack",
      "Rend",
      "Acid Breath (Recharge 5-6)",
    ]);
    expect(m.actions[1].desc).toBe(
      "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage plus 2 (1d4) Acid damage.",
    );
    expect(m.actions[2].desc).toContain("Failure: 22 (5d8) Acid damage.");
  });

  it("has no warnings", () => {
    expect(warnings).toEqual([]);
  });
});

describe("parseStatBlock on a noisy homebrew block", () => {
  const {
    monster: m,
    warnings,
    flags,
  } = parseStatBlock(fixture("homebrew-marsh-wyrd.txt"));

  it("handles OCR noise in saves and fractions", () => {
    expect(m.intelligence).toBe(12);
    // The homebrew block's DEX +4 and WIS +5 saves don't fit PB +2, so they are
    // flagged for the DM instead of being stored.
    expect(m.saving_throws).toEqual({});
    expect(flags.map((f) => f.message)).toEqual([
      'DEX save is unclear (read "+4").',
      'WIS save is unclear (read "+5").',
    ]);
    // Each has one clear reading, so ticking it stores that value as printed.
    expect(flags.map((f) => f.save)).toEqual([
      { ability: "dex", value: 4 },
      { ability: "wis", value: 5 },
    ]);
    expect(m.challenge_rating).toBe(0.5);
    expect(m.xp).toBe(100);
    expect(m.xp_in_lair).toBe(150);
  });

  it("splits 2024 immunities into damage and conditions", () => {
    expect(m.damage_resistances).toEqual(["cold", "necrotic"]);
    expect(m.damage_immunities).toEqual(["poison"]);
    expect(m.condition_immunities).toEqual(["charmed", "poisoned"]);
    expect(m.gear).toEqual(["Bone Staff"]);
  });

  it("reads hover, reactions, legendary intro and de-hyphenates", () => {
    expect(m.speed).toEqual({
      walk: "20 ft.",
      fly: "40 ft.",
      hover: true,
      swim: "30 ft.",
    });
    expect(m.special_abilities[0].desc).toBe(
      "The wyrd ignores difficult terrain made of mud or water.",
    );
    expect(m.actions[2].desc).toContain("one creature the wyrd can see");
    expect(m.reactions.map((a) => a.name)).toEqual(["Sink"]);
    expect(m.legendary_actions_intro).toMatch(/^Legendary Action Uses: 2\./);
    expect(m.legendary_actions.map((a) => a.name)).toEqual(["Lure"]);
    expect(warnings).toEqual([]);
  });
});

describe("parseStatBlock warnings", () => {
  it("flags what it could not read", () => {
    const { warnings } = parseStatBlock("GOBLIN THING\nsome garbage");
    expect(warnings).toContain("Missing AC.");
    expect(warnings).toContain("Missing CR.");
    expect(warnings).toContain("No actions found.");
  });
});

describe("helpers", () => {
  it("cleans box borders", () => {
    expect(cleanLine("| Immunities Acid l")).toBe("Immunities Acid");
  });
  it("reads signed numbers with OCR noise", () => {
    expect(readSigned("41")).toBe(1);
    expect(readSigned("–2")).toBe(-2);
    expect(readSigned("+5")).toBe(5);
  });
  it("parses CR fractions", () => {
    expect(parseCr("1/4")).toBe(0.25);
    expect(parseCr("12")).toBe(12);
  });
});

describe("parseStatBlock on real noisy OCR (SRD 5.2.1 Young Black Dragon)", () => {
  const { monster: m, warnings } = parseStatBlock(
    fixture("ocr-young-black-dragon.txt"),
  );

  it("reads CR glued to its label and headings with trailing noise", () => {
    expect(m.challenge_rating).toBe(7);
    expect(m.xp).toBe(2900);
    expect(m.special_abilities.map((a) => a.name)).toEqual(["Amphibious"]);
    expect(m.actions.map((a) => a.name)).toEqual([
      "Multiattack",
      "Rend",
      "Acid Breath (Recharge 5-6)",
    ]);
  });

  it("drops art noise and stray brackets from action text", () => {
    expect(m.actions[2].desc).toBe(
      "Dexterity Saving Throw: DC 14, each creature in a 30-foot-long, 5-foot-wide Line. Failure: 49 (14d6) Acid damage. Success: Half damage.",
    );
  });

  it("refuses a misread score instead of guessing, and says so", () => {
    expect([m.strength, m.dexterity, m.constitution]).toEqual([19, 14, 17]);
    expect([m.intelligence, m.wisdom]).toEqual([12, 11]);
    expect(m.saving_throws).toEqual({ dex: 5, wis: 3 });
    expect(m.charisma).toBeNull();
    expect(warnings).toEqual(["Missing charisma."]);
  });
});

describe("parseStatBlock never drops a value silently", () => {
  const base = fixture("ocr-black-dragon-wyrmling.txt");

  it("sorts condition-only immunities without a semicolon", () => {
    const { monster: m } = parseStatBlock(
      base.replace(/Immunities Acid l/, "Immunities Charmed, Frightened"),
    );
    expect(m.damage_immunities).toEqual([]);
    expect(m.condition_immunities).toEqual(["charmed", "frightened"]);
  });

  it("flags a speed part it could not read, as fix-only", () => {
    const { monster: m, flags } = parseStatBlock(
      base.replace("Speed 30 ft.,", "Speed 3O ft.,"),
    );
    expect(m.speed.walk).toBeUndefined();
    const f = flags.find((x) => x.field === "speed");
    expect(f?.message).toMatch(/Part of the speed is unreadable/);
    expect(f?.fixOnly).toBe(true);
  });

  it("makes an unreadable skill fix-only", () => {
    const { flags } = parseStatBlock(base.replace("Stealth +4", "Stealth +l"));
    const f = flags.find((x) => x.field === "skills");
    expect(f?.fixOnly).toBe(true);
  });
});

it("makes a missing save fix-only", () => {
  const text = readFileSync(
    join(__dirname, "fixtures", "ocr-black-dragon-wyrmling.txt"),
    "utf8",
  );
  const line = text.split("\n").find((l) => /Dex\s*14/i.test(l)) ?? "";
  const cut = line.replace(/(Dex\s*14\s+\+2)\s+\+4/i, "$1");
  expect(cut).not.toBe(line);
  const { flags } = parseStatBlock(text.replace(line, cut));
  const f = flags.find((x) => x.message === "DEX save is missing.");
  expect(f?.fixOnly).toBe(true);
});

describe("parseStatBlock reads header numbers whole", () => {
  const base = readFileSync(
    join(__dirname, "fixtures", "ocr-black-dragon-wyrmling.txt"),
    "utf8",
  );
  const acLine = base.split("\n").find((l) => /AC\s*\d+/.test(l)) ?? "";
  const hpLine = base.split("\n").find((l) => /HP\s*\d+/.test(l)) ?? "";

  it("flags 'AC 1T' instead of storing AC 1", () => {
    const { monster: m, flags } = parseStatBlock(
      base.replace(acLine, acLine.replace(/AC\s*(\d)\d/, "AC $1T")),
    );
    expect(m.armor_class).toEqual([]);
    const f = flags.find((x) => x.field === "armor_class");
    expect(f?.fixOnly).toBe(true);
  });

  it("flags an unreadable HP", () => {
    const { monster: m, flags } = parseStatBlock(
      base.replace(hpLine, hpLine.replace(/HP\s*(\d)\d/, "HP $1O")),
    );
    expect(m.hit_points).toBeNull();
    expect(flags.find((x) => x.field === "hit_points")?.fixOnly).toBe(true);
  });

  it("flags an unreadable initiative", () => {
    const { monster: m, flags } = parseStatBlock(
      base.replace(
        acLine,
        acLine.replace(/Initiative\s*\+(\d)/, "Initiative +$1T"),
      ),
    );
    expect(m.initiative).toBeFalsy();
    expect(flags.find((x) => x.field === "initiative")?.fixOnly).toBe(true);
  });
});

it("starts an entry from a name-only line", () => {
  const text = readFileSync(
    join(__dirname, "fixtures", "ocr-black-dragon-wyrmling.txt"),
    "utf8",
  );
  const whole = parseStatBlock(text).monster.actions.map((a) => a.name);
  const split = parseStatBlock(
    text.replace(
      "Acid Breath (Recharge 5-6). Dexterity",
      "Acid Breath (Recharge 5-6).\nDexterity",
    ),
  ).monster;
  expect(split.actions.map((a) => a.name)).toEqual(whole);
  expect(
    split.actions.find((a) => a.name.startsWith("Acid Breath"))?.desc,
  ).toMatch(/^Dexterity Saving Throw/);
});

it("recovers a field whose label OCR damaged", () => {
  const text = readFileSync(
    join(__dirname, "fixtures", "ocr-black-dragon-wyrmling.txt"),
    "utf8",
  );
  const before = parseStatBlock(text).monster.damage_immunities;
  const { monster: m } = parseStatBlock(
    text.replace("Immunities", "lmmunities"),
  );
  expect(before.length).toBeGreaterThan(0);
  expect(m.damage_immunities).toEqual(before);
});

it("flags text left over after a skill bonus", () => {
  const { flags } = parseStatBlock(
    readFileSync(
      join(__dirname, "fixtures", "ocr-black-dragon-wyrmling.txt"),
      "utf8",
    ).replace("Stealth +4", "Stealth +4 Qzxv Acid"),
  );
  expect(flags.find((f) => /unread text/.test(f.message))?.fixOnly).toBe(true);
});

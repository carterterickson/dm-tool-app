// Each case is a misread the 216-block benchmark let through silently before.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkStatBlock } from "@/features/library/check-statblock";
import { parseStatBlock } from "@/features/library/parse-statblock";

const base = readFileSync(
  join(__dirname, "fixtures", "ocr-black-dragon-wyrmling.txt"),
  "utf8",
);
const parse = (t: string) => parseStatBlock(t);
const issues = (t: string) => {
  const p = parseStatBlock(t);
  return [...p.flags, ...checkStatBlock(p.monster)];
};
const has = (t: string, re: RegExp) =>
  issues(t).filter((i) => re.test(i.message));

describe("CR line", () => {
  it("recovers a garbled CR the XP confirms, and keeps it out of Languages", () => {
    const { monster: m, flags } = parse(base.replace("CR 2 (", "CRZ ("));
    expect(m.challenge_rating).toBe(2);
    expect(m.languages).toBe("Draconic");
    expect(flags.filter((f) => f.field === "challenge_rating")).toEqual([]);
  });

  it("refuses a garbled CR the XP doesn't confirm", () => {
    const { monster: m, flags } = parse(base.replace("CR 2 (", "CRS ("));
    expect(m.challenge_rating).toBeNull();
    expect(m.languages).toBe("Draconic");
    const f = flags.find((x) => x.field === "challenge_rating");
    expect(f?.fixOnly).toBe(true);
  });

  it("files entries under Traits when the heading after CR is garbled, and says so", () => {
    const { monster: m, flags } = parse(base.replace("| TRAITS", "TRAD:"));
    expect(m.special_abilities.map((a) => a.name)).toEqual(["Amphibious"]);
    expect(
      flags.some((f) => /heading above "Amphibious"/.test(f.message)),
    ).toBe(true);
  });
});

describe("header", () => {
  it("keeps a wrapped lowercase 'languages' line in Languages", () => {
    const { monster: m } = parse(
      base.replace(
        "Languages Draconic |",
        "Languages Understands Common plus two other\nlanguages but can't speak",
      ),
    );
    expect(m.languages).toBe(
      "Understands Common plus two other languages but can't speak",
    );
  });

  it("still reads a field whose label OCR lowercased", () => {
    const { monster: m } = parse(base.replace("| Skills", "skills"));
    expect(m.skills).toEqual({ perception: 4, stealth: 4 });
  });

  it("reads an ability row whose STR label OCR mangled", () => {
    const { monster: m } = parse(base.replace("| STR 15", "S'R 15"));
    expect([m.strength, m.dexterity, m.constitution]).toEqual([15, 14, 13]);
    expect(m.speed).toEqual({ walk: "30 ft.", fly: "60 ft.", swim: "30 ft." });
  });

  it("reads initiative when only the AC number is garbled", () => {
    const { monster: m, flags } = parse(
      base.replace("AC17 Initiative", "ACT Initiative"),
    );
    expect(m.initiative).toEqual({ modifier: 4, score: 14 });
    expect(flags.find((f) => f.field === "armor_class")?.fixOnly).toBe(true);
  });

  it("flags a header line no field could read", () => {
    const f = has(
      base.replace("| AC17", "Qzx Vbn 12\n| AC17"),
      /Couldn't read this line/,
    );
    expect(f[0]?.fixOnly).toBe(true);
  });

  it("flags a garbled field swallowed by Languages", () => {
    expect(
      has(
        base.replace("Languages Draconic |", "Languages Draconic\nQzx Vbn 12"),
        /aren't languages \(Qzx, Vbn\)/,
      ),
    ).toHaveLength(1);
  });

  it("flags text merged after Passive Perception", () => {
    expect(
      has(
        base.replace(
          "Passive Perception 14 I",
          "Passive Perception 14\nQzx Vbn 12",
        ),
        /Senses line has unread text/,
      )[0]?.fixOnly,
    ).toBe(true);
  });

  it("flags junk words in the alignment", () => {
    expect(
      has(base.replace("Chaotic Evil", "Chaotic Evil bg"), /Alignment/),
    ).toHaveLength(1);
  });
});

describe("ability scores and saves", () => {
  it("refuses a score whose last digit is a letter the modifier can't settle", () => {
    // 28 and 29 both give +9; "S" can be 8 or 9.
    const { monster: m, flags } = parse(
      base.replace("Con13 +1 +1", "Con2S +9 +9"),
    );
    expect(m.constitution).toBeNull();
    expect(flags.find((f) => f.field === "constitution")?.fixOnly).toBe(true);
  });

  it("still reads a letter the modifier settles ('CHAS -3' is 5)", () => {
    const { monster: m } = parse(base.replace("CHA13 +1 +", "CHAS -3 -3"));
    expect(m.charisma).toBe(5);
  });

  it("doesn't store a save printed without its sign", () => {
    // "INT 7 -2 2": the save is -2 (not proficient), not +2.
    const { monster: m } = parse(base.replace("INT 10 +0 +0", "INT 7 -2 2"));
    expect(m.intelligence).toBe(7);
    expect(m.saving_throws.int).toBeUndefined();
  });

  it("asks the DM to confirm a score whose modifier is unreadable", () => {
    const { monster: m, flags } = parse(
      base.replace("INT 10 +0 +0", "INT 10 &0 +0"),
    );
    expect(m.intelligence).toBe(10);
    const f = flags.find((x) => x.field === "intelligence");
    expect(f?.message).toMatch(/unchecked/);
    expect(f?.fixOnly).toBeFalsy();
  });

  it("refuses a lettered score when the modifier is unreadable", () => {
    const { monster: m } = parse(base.replace("INT 10 +0 +0", "INT l3 + +"));
    expect(m.intelligence).toBeNull();
  });
});

describe("rules text", () => {
  it("skips art scraps between entries", () => {
    const { monster: m } = parse(
      base.replace("| Acid Breath", "| —\nw\n| Acid Breath"),
    );
    expect(m.actions.map((a) => a.name)).toEqual([
      "Multiattack",
      "Rend",
      "Acid Breath (Recharge 5-6)",
    ]);
  });

  it("starts a new entry after one whose final period OCR read as a comma", () => {
    const { monster: m } = parse(
      base.replace(
        "Acid damage. |\n| Acid Breath",
        "Acid damage, |\n| Acid Breath",
      ),
    );
    expect(m.actions).toHaveLength(3);
  });

  it("keeps a '1' at the end of a rules line", () => {
    const { monster: m } = parse(
      base.replace(
        "Slashing damage plus 2 (1d4) Acid damage.",
        "Slashing damage, and the target is Poisoned for 1\nhour.",
      ),
    );
    expect(m.actions[1].desc).toContain("Poisoned for 1 hour.");
  });

  it("flags a number OCR turned into a letter or symbol", () => {
    expect(
      has(base.replace("reach 5 ft.", "reach Z ft."), /number is unreadable/)[0]
        ?.fixOnly,
    ).toBe(true);
    expect(
      has(base.replace("DC 11,", "DC §,"), /number is unreadable/),
    ).toHaveLength(1);
  });

  it("keeps short wrapped words and plain uses of range/reach", () => {
    const t = base.replace(
      "Slashing damage plus 2 (1d4) Acid damage.",
      "Slashing damage\nor\nAcid damage if the target is within range of it.",
    );
    expect(parse(t).monster.actions[1].desc).toContain(
      "Slashing damage or Acid damage if the target is within range of it.",
    );
    expect(has(t, /number is unreadable/)).toEqual([]);
  });

  it("flags an attack Multiattack names that no entry has", () => {
    const f = has(
      base.replace("two Rend attacks", "two Claw attacks"),
      /Multiattack uses "Claw"/,
    );
    expect(f).toHaveLength(1);
    expect(f[0].fixOnly).toBeFalsy();
  });

  it("flags an entry name one letter off a known word", () => {
    expect(
      has(
        base.replace("Amphibious.", "Amphibicus."),
        /misread of "Amphibious"/,
      ),
    ).toHaveLength(1);
  });
});

describe("selection problems", () => {
  it("flags text that stops mid-sentence", () => {
    const cut = base.replace(
      "Failure: 22 (5d8) Acid damage. Success: Half damage.",
      "Failure: 22 (5d8) Acid",
    );
    const f = has(cut, /stops mid-sentence/);
    expect(f[0]?.fixOnly).toBe(true);
  });

  it("flags a selection with no actions", () => {
    const cut = base.slice(0, base.indexOf("ACTIONS"));
    expect(has(cut, /No Actions found: the selection/)[0]?.fixOnly).toBe(true);
  });

  it("flags two stat blocks in one selection", () => {
    expect(has(base + "\n" + base, /more than one stat block/)).toHaveLength(1);
  });

  it("raises none of these on a clean block", () => {
    const fields = issues(base).map((i) => i.field);
    expect(fields).not.toContain("block");
    expect(fields).not.toContain("alignment");
  });
});

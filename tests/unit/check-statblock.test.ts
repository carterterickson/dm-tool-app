import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyConfirmed,
  checkStatBlock,
  diceAverage,
  proficiencyForCr,
} from "@/features/library/check-statblock";
import { parseStatBlock } from "@/features/library/parse-statblock";

const fixture = (name: string) =>
  readFileSync(join(__dirname, "fixtures", name), "utf8");

describe("game math", () => {
  it("averages dice the way stat blocks print them", () => {
    expect(diceAverage(15, 10, 45)).toBe(127);
    expect(diceAverage(2, 4, 4)).toBe(9);
    expect(diceAverage(1, 6, 0)).toBe(3);
  });
  it("derives proficiency bonus from CR", () => {
    expect(
      [0, 0.5, 4, 5, 8, 9, 13, 17, 21, 25, 29, 30].map(proficiencyForCr),
    ).toEqual([2, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 9]);
  });
});

describe("checkStatBlock", () => {
  const clean = parseStatBlock(fixture("ocr-young-black-dragon.txt")).monster;

  it("passes a correctly read block (SRD Young Black Dragon)", () => {
    // The fixture has CHA misread by OCR; put the book value back first.
    const m = { ...clean, charisma: clean.charisma ?? 15 };
    expect(checkStatBlock(m)).toEqual([]);
  });

  it.each([
    ["HP", { hit_points: 172 }, "hit_points"],
    ["XP", { xp: 2600 }, "xp"],
    ["PB", { proficiency_bonus: 2 }, "proficiency_bonus"],
    ["save", { saving_throws: { dex: 4 } }, "saving_throws"],
    ["skill", { skills: { perception: 6, stealth: 3 } }, "skills"],
    ["initiative", { initiative: { modifier: 5, score: 13 } }, "initiative"],
    ["hit dice", { hit_dice: "15d10+40" }, "hit_dice"],
    ["CR", { challenge_rating: 7.5 }, "challenge_rating"],
  ])("flags a misread %s", (_label, patch, field) => {
    const m = { ...clean, charisma: 15, ...patch };
    expect(checkStatBlock(m).map((i) => i.field)).toContain(field);
  });

  it("flags a damage average that doesn't match its dice", () => {
    const m = {
      ...clean,
      charisma: 15,
      actions: clean.actions.map((a) =>
        a.name === "Rend"
          ? { ...a, desc: a.desc.replace("Hit: 9", "Hit: 3") }
          : a,
      ),
    };
    expect(
      checkStatBlock(m).some((i) => i.message.includes("should average 9")),
    ).toBe(true);
  });

  it("flags an attack bonus no ability can produce", () => {
    const m = {
      ...clean,
      charisma: 15,
      actions: clean.actions.map((a) =>
        a.name === "Rend" ? { ...a, desc: a.desc.replace("+7", "+1") } : a,
      ),
    };
    expect(checkStatBlock(m).some((i) => i.message.includes("attack +1"))).toBe(
      true,
    );
  });

  it("flags every missing core number", () => {
    const fields = checkStatBlock(
      parseStatBlock("GOBLIN\nSmall Fey, Neutral").monster,
    ).map((i) => i.field);
    for (const f of [
      "armor_class",
      "hit_points",
      "challenge_rating",
      "strength",
      "actions",
    ])
      expect(fields).toContain(f);
  });
});

describe("applyConfirmed", () => {
  const { monster, flags } = parseStatBlock(fixture("homebrew-marsh-wyrd.txt"));
  const issues = [...flags, ...checkStatBlock(monster)];
  const all = new Set(issues.map((i) => i.message));

  it("stores each save the DM confirmed as printed", () => {
    const saved = applyConfirmed(monster, issues, all);
    expect(saved.saving_throws).toEqual({ dex: 4, wis: 5 });
    expect(monster.saving_throws).toEqual({}); // the parsed block is untouched
  });

  it("refuses while any item is unchecked", () => {
    expect(() => applyConfirmed(monster, issues, new Set())).toThrow(
      /Unchecked/,
    );
  });

  it("refuses a blank score even if ticked", () => {
    const text = fixture("homebrew-marsh-wyrd.txt").replace(
      "STR 16 +3 +3",
      "STR 1? +3 +3",
    );
    const p = parseStatBlock(text);
    const iss = [...p.flags, ...checkStatBlock(p.monster)];
    const str = iss.filter((i) => i.field === "strength");
    expect(str.length).toBeGreaterThan(0);
    expect(str.every((i) => i.fixOnly)).toBe(true);
    expect(() =>
      applyConfirmed(p.monster, iss, new Set(iss.map((i) => i.message))),
    ).toThrow(/Needs a fix/);
  });
});

it("blocks saving when the Speed line is missing", () => {
  const text = fixture("ocr-black-dragon-wyrmling.txt")
    .split("\n")
    .filter((l) => !/Speed/.test(l))
    .join("\n");
  const { monster } = parseStatBlock(text);
  const issue = checkStatBlock(monster).find((i) => i.field === "speed");
  expect(issue).toEqual({
    field: "speed",
    message: "Speed is missing.",
    fixOnly: true,
  });
});

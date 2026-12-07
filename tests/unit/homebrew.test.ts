import { describe, expect, it } from "vitest";
import { MAX_IMAGE_CHARS, safeImage } from "@/features/compendium/entry";
import {
  blankMonster,
  joinItemType,
  splitItemType,
  formToMonster,
  monsterProblems,
  monsterToForm,
  normalizeEntry,
  parseHomebrewJson,
  readAbilities,
  readBonuses,
  readCr,
  readSenses,
  readSpeed,
  spellToForm,
} from "@/features/compendium/homebrew";
import type { MonsterData } from "@/features/compendium/monster";
import { abilityTitle, armorClass, saves } from "@/features/compendium/monster";
import srd from "./fixtures/srd-monsters.json";

const monsters = srd as unknown as Record<string, MonsterData>;

describe("homebrew monster form", () => {
  it("reads CRs, bonuses, speed and senses", () => {
    expect(readCr("1/4")).toBe(0.25);
    expect(readCr("31")).toBeNull();
    expect(readBonuses("Dex +4, wisdom +2", true)).toEqual({ dex: 4, wis: 2 });
    expect(readBonuses("stealth +6, Sleight of hand −1")).toEqual({ Stealth: 6, "Sleight Of Hand": -1 });
    expect(readSpeed("30 ft., fly 60 ft. (hover)")).toEqual({ walk: "30 ft.", fly: "60 ft.", hover: true });
    expect(readSenses("Darkvision 60 ft., Passive Perception 12")).toEqual({ darkvision: "60 ft.", passive_perception: 12 });
    expect(readAbilities("Bite. Hit: 5.\n\nPack Tactics. Advantage.")).toEqual([
      { name: "Bite", desc: "Hit: 5." },
      { name: "Pack Tactics", desc: "Advantage." },
    ]);
  });

  it("fills XP and proficiency from CR", () => {
    const m = formToMonster({ ...blankMonster(), name: "Bog Wight", cr: "3" });
    expect(m.xp).toBe(700);
    expect(m.proficiency_bonus).toBe(2);
    expect(armorClass(m)).toBe(13);
  });

  it("round-trips an SRD creature through the form without losing numbers", () => {
    for (const key of Object.keys(monsters).slice(0, 12)) {
      const src = monsters[key];
      const back = formToMonster(monsterToForm(src));
      expect(back.name).toBe(src.name);
      expect(armorClass(back)).toBe(armorClass(src));
      expect(back.hit_points).toBe(src.hit_points);
      expect(back.challenge_rating).toBe(src.challenge_rating);
      expect(back.dexterity).toBe(src.dexterity);
      expect(saves(back)).toEqual(saves(src));
      expect(back.actions?.map((a) => a.name)).toEqual(src.actions?.map((a) => abilityTitle(a).replace(/\.$/, "")) ?? []);
    }
  });

  it("lists problems that block a save", () => {
    expect(monsterProblems({ ...blankMonster(), name: "", cr: "x", str: "abc" })).toEqual([
      "Give it a name.",
      "Challenge rating should be 0–30 or a fraction like 1/4.",
      "STR should be a number.",
    ]);
    expect(monsterProblems({ ...blankMonster(), name: "Ok" })).toEqual([]);
  });
});

describe("homebrew JSON import", () => {
  it("reads Open5e monsters, spells and items", () => {
    const m = normalizeEntry({ name: "Bog Wight", challenge_rating: "1/2", armor_class: 14, armor_desc: "natural armor", speed: { walk: 30, swim: 20 }, dexterity_save: 4, senses: "darkvision 60 ft., passive Perception 10" });
    expect(m?.kind).toBe("creature");
    const d = m!.data as unknown as MonsterData;
    expect(d.challenge_rating).toBe(0.5);
    expect(d.armor_class).toEqual([{ value: 14, type: "natural armor" }]);
    expect(d.speed).toEqual({ walk: "30 ft.", swim: "20 ft." });
    expect(d.saving_throws).toEqual({ dex: 4 });
    expect(d.xp).toBe(100);

    const s = normalizeEntry({ name: "Mud Bolt", level: "1st-level", school: "evocation", desc: "Mud.", components: "V, S, M", concentration: "yes", dnd_class: "Druid, Wizard" });
    expect(s).toMatchObject({ kind: "spell", data: { level: 1, school: "Evocation", components: ["V", "S", "M"], concentration: true, classes: ["Druid", "Wizard"] } });
    expect(normalizeEntry({ name: "Spark", level: "Cantrip", school: "evocation", desc: "Zap." })?.data).toMatchObject({ level: 0 });

    const i = normalizeEntry({ name: "Shell", type: "Wondrous item", rarity: "very rare", requires_attunement: "requires attunement by a druid", desc: "Hums." });
    expect(i).toMatchObject({ kind: "magic_item", data: { rarity: "Very Rare", attunement: true, attunement_by: "by a druid" } });
  });

  it("takes a list or an Open5e page and counts what it skipped", () => {
    expect(parseHomebrewJson("nope")).toEqual({ error: "That isn't valid JSON." });
    const r = parseHomebrewJson(JSON.stringify({ results: [{ name: "A", challenge_rating: 1 }, { name: "B" }, 5] }));
    expect("entries" in r && r.entries.map((e) => e.name)).toEqual(["A"]);
    expect("skipped" in r && r.skipped).toBe(2);
    expect(parseHomebrewJson("[]")).toEqual({ error: "No monsters, spells or items found in that JSON." });
  });

  it("keeps concentration out of the editable duration", () => {
    const s = spellToForm({ name: "Hex", level: 1, school: { name: "Enchantment" }, duration: "Up to 1 hour", concentration: true, desc: "x" });
    expect(s.duration).toBe("Up to 1 hour");
    expect(s.concentration).toBe(true);
  });
});

describe("item types", () => {
  it("splits and joins a base item in brackets", () => {
    expect(splitItemType("Weapon (Longsword)")).toEqual({ base: "Weapon", which: "Longsword" });
    expect(splitItemType("Wondrous Item")).toEqual({ base: "Wondrous Item", which: "" });
    expect(joinItemType("Armor", " Plate ")).toBe("Armor (Plate)");
    expect(joinItemType("Ring", "")).toBe("Ring");
  });
});

describe("entry pictures", () => {
  it("keeps only small inline images", () => {
    expect(safeImage("data:image/webp;base64,AAAA")).toBe("data:image/webp;base64,AAAA");
    expect(safeImage("https://example.com/a.png")).toBeUndefined();
    expect(safeImage("data:image/svg+xml;base64,AAAA")).toBeUndefined();
    expect(safeImage(`data:image/jpeg;base64,${"A".repeat(MAX_IMAGE_CHARS)}`)).toBeUndefined();
    expect(safeImage(42)).toBeUndefined();
  });
});

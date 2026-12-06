import { describe, expect, it } from "vitest";
import { CR_TABLE, crRow, quickMonster, scaleDamage, scaleMonster } from "@/features/compendium/scaling";

const ogre = {
  name: "Ogre",
  armor_class: [{ value: 11, type: "armor" }],
  hit_points: 68,
  challenge_rating: 2,
  actions: [{ name: "Greatclub", desc: "Melee Attack Roll: +6, reach 5 ft. Hit: 13 (2d8 + 4) Bludgeoning damage. +6 to hit. DC 13 Strength save." }],
};

describe("stats by CR", () => {
  it("covers CR 0 to 30 and rises monotonically", () => {
    expect(CR_TABLE).toHaveLength(34);
    for (let i = 1; i < CR_TABLE.length; i++) {
      expect(CR_TABLE[i].hp).toBeGreaterThan(CR_TABLE[i - 1].hp);
      expect(CR_TABLE[i].damage).toBeGreaterThanOrEqual(CR_TABLE[i - 1].damage);
    }
    expect(crRow(5)).toMatchObject({ prof: 3, xp: 1800, label: "5" });
    expect(crRow(0.25).label).toBe("1/4");
  });
});

describe("scale by CR", () => {
  it("re-rolls damage dice toward a ratio", () => {
    expect(scaleDamage("Hit: 13 (2d8 + 4) damage", 2)).toBe("Hit: 26 (5d8 + 4) damage");
    expect(scaleDamage("7 (2d6)", 0.5)).toBe("3 (1d6)");
    expect(scaleDamage("8 (1d6 + 5)", 0.3)).toBe("3 (1d6)");
  });
  it("moves HP, AC, to-hit, DC and damage and lists the diff", () => {
    const { monster, diff } = scaleMonster(ogre, 6);
    expect(monster.challenge_rating).toBe(6);
    expect(monster.hit_points).toBeGreaterThan(68);
    expect((monster.armor_class as { value: number }[])[0].value).toBe(11 + crRow(6).ac - crRow(2).ac);
    expect(monster.actions?.[0].desc).toMatch(/\+\d+ to hit/);
    expect(monster.actions?.[0].desc).not.toContain("13 (2d8 + 4)");
    expect(diff.map((d) => d.label)).toContain("Greatclub");
    expect(ogre.hit_points).toBe(68);
  });
});

describe("quick monster", () => {
  it("builds a stat block on target for its CR and role", () => {
    const m = quickMonster({ name: "Bog hag", cr: 5, role: "controller", signature: "Choking mud" });
    const r = crRow(5);
    expect(m).toMatchObject({ name: "Bog hag", challenge_rating: 5, xp: 1800, armor_class: r.ac });
    expect(m.actions?.map((a) => a.name)).toEqual(["Multiattack", "Bolt", "Choking mud (Recharge 5–6)"]);
    expect(m.actions?.[2].desc).toContain(`DC ${r.dc + 1}`);
    expect(quickMonster({ name: "", cr: 1, role: "brute", signature: "" }).hit_points).toBeGreaterThan(r.hp - 200);
  });
});

import srd from "./fixtures/srd-monsters.json";
import type { MonsterData } from "@/features/compendium/monster";
import { scaleDice } from "@/features/compendium/scaling";

describe("scaling a 2024 SRD stat block", () => {
  it("shifts 'Attack Roll: +N', attack_bonus and damage_dice", () => {
    const g = srd["goblin-warrior"] as unknown as MonsterData;
    const { monster } = scaleMonster(g, 4);
    const a = monster.actions![0] as unknown as { desc: string; attack_bonus: number; damage: { damage_dice: string }[] };
    const shift = crRow(4).attack - crRow(g.challenge_rating!).attack;
    expect(a.desc).toContain(`Attack Roll: +${4 + shift}`);
    expect(a.attack_bonus).toBe(4 + shift);
    expect(a.damage[0].damage_dice).not.toBe("1d6+2");
    expect(scaleDice("1d6+2", 3)).toBe("4d6+2");
  });
});

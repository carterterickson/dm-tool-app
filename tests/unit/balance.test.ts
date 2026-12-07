import { describe, expect, it } from "vitest";
import { abilityDamage, checkBalance, closest, crSteps, estimateCr, monsterStats, SRD_STATS } from "@/features/compendium/balance";
import type { MonsterData } from "@/features/compendium/monster";
import { CRS } from "@/features/compendium/scaling";
import { formToMonster, monsterToForm } from "@/features/compendium/homebrew";
import srd from "./fixtures/srd-monsters.json";

const monsters = srd as unknown as Record<string, MonsterData>;
const byId = (id: string) => SRD_STATS.find((s) => s.id === id)!;
const step = (cr: number) => CRS.indexOf(cr);

describe("reading a stat block", () => {
  it("adds every damage roll in an ability and counts situational extras as half", () => {
    expect(abilityDamage("Melee Attack Roll: +14, reach 10 ft. Hit: 13 (1d10 + 8) Slashing damage plus 5 (2d4) Fire damage.")).toBe(18);
    expect(abilityDamage("Hit: 5 (1d6 + 2) Slashing damage, plus 2 (1d4) Slashing damage if the attack roll had Advantage.")).toBe(6);
    expect(abilityDamage("Dexterity Saving Throw: DC 21. Failure: 59 (17d6) Fire damage. Success: Half damage.")).toBe(59);
    // One or the other, never both.
    expect(abilityDamage("Hit: 7 (1d8 + 3) Slashing damage, or 8 (1d10 + 3) Slashing damage if used with two hands.")).toBe(8);
    // Healing isn't damage.
    expect(abilityDamage("Hit: 8 (1d10 + 3) Necrotic damage. The monster regains 8 (1d10 + 3) Hit Points.")).toBe(8);
    // Fixed damage with no roll.
    expect(abilityDamage("Melee Attack Roll: +0, reach 5 ft. Hit: 1 Slashing damage.")).toBe(1);
  });

  it("reads 2014-style Multiattack (one with its bite and one with its claws)", () => {
    const s = monsterStats({
      name: "Bog Lurker",
      hit_points: 30,
      actions: [
        { name: "Multiattack", desc: "The lurker makes two attacks: one with its bite and one with its\nclaws." },
        { name: "Bite", desc: "Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 7 (1d8 + 3) piercing damage." },
        { name: "Claws", desc: "Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 10 (2d6 + 3) slashing damage." },
      ],
    });
    expect(s.dpr).toBe(17);
  });

  it("spends a legendary action's stated cost", () => {
    const s = monsterStats({
      name: "X",
      hit_points: 10,
      actions: [],
      legendary_actions: [{ name: "Wing Attack (Costs 2 Actions)", desc: "Each creature within 10 feet takes 10 (3d6) Bludgeoning damage." }],
    });
    // 3 uses buy one 2-use activation: 10 damage, at half weight.
    expect(s.dpr).toBe(5);
    const tail = monsterStats({
      name: "Y",
      hit_points: 10,
      actions: [{ name: "Tail", desc: "Melee Attack Roll: +5, reach 10 ft. Hit: 10 (2d6 + 3) Bludgeoning damage." }],
      legendary_actions: [{ name: "Tail", desc: "The dragon makes a Tail attack." }],
    });
    // Tail every round (10) + 3 legendary Tails at half weight (15).
    expect(tail.dpr).toBe(25);
  });

  it("keeps a copied monster's recharge limits, so the workshop reads it like the yardstick does", () => {
    const copy = formToMonster(monsterToForm(monsters["adult-red-dragon"]));
    expect(copy.actions?.find((a) => a.name.startsWith("Fire Breath"))?.name).toBe("Fire Breath (Recharge 5–6)");
    expect(monsterStats(copy).dpr).toBe(monsterStats(monsters["adult-red-dragon"]).dpr);
  });

  it("doesn't crash on an odd CR like 31/1 or 1/0", () => {
    for (const cr of [31, Infinity, NaN, -1]) expect(checkBalance({ name: "X", challenge_rating: cr, hit_points: 10, actions: [] }).stated).toBeNull();
  });

  it("reads Multiattack, breath weapons and legendary actions (Adult Red Dragon)", () => {
    const s = monsterStats(monsters["adult-red-dragon"]);
    expect(s).toMatchObject({ ac: 19, hp: 256, ehp: 256, attack: 14, dc: 21 });
    // 3 Rends (54) a round; Fire Breath (59 × 2 targets) once in three rounds; Pounce (a Rend) for all 3 legendary uses, at half weight.
    expect(s.dpr).toBeCloseTo((118 + 54 * 2) / 3 + (18 * 3) / 2, 0);
  });

  it("matches the numbers stored in the yardstick", () => {
    for (const id of ["goblin-warrior", "adult-red-dragon"]) {
      const { ac, hp, ehp, dpr, attack, dc } = byId(id);
      expect(monsterStats(monsters[id])).toEqual({ ac, hp, ehp, dpr, attack, dc });
    }
  });

  it("counts weapon resistance as tougher", () => {
    const base: MonsterData = { name: "X", armor_class: 12, hit_points: 40, actions: [] };
    expect(monsterStats(base).ehp).toBe(40);
    expect(monsterStats({ ...base, damage_resistances: ["Bludgeoning, Piercing, Slashing"] }).ehp).toBe(60);
    expect(monsterStats({ ...base, damage_immunities: ["Poison"] }).ehp).toBe(40);
  });
});

describe("estimating CR against the SRD", () => {
  it("has all 341 SRD 5.2.1 monsters", () => {
    expect(SRD_STATS).toHaveLength(341);
  });

  it("puts known SRD monsters on their own CR", () => {
    const known = ["goblin-warrior", "bandit", "cultist", "skeleton", "ghoul", "bugbear-warrior", "ogre", "griffon", "basilisk", "mage", "manticore", "troll", "chimera", "hill-giant", "stone-giant", "young-red-dragon", "tyrannosaurus-rex", "ancient-black-dragon"];
    for (const id of known) expect([id, estimateCr(byId(id))]).toEqual([id, byId(id).cr]);
  });

  it("lands about half of all SRD monsters exactly, and 9 in 10 within one step", () => {
    let exact = 0;
    let near = 0;
    for (const s of SRD_STATS) {
      const { def, off } = crSteps(s);
      const d = Math.abs(Math.round((def + off) / 2) - step(s.cr));
      if (d === 0) exact++;
      if (d <= 1) near++;
    }
    expect(exact / SRD_STATS.length).toBeGreaterThan(0.5);
    expect(near / SRD_STATS.length).toBeGreaterThan(0.9);
  });
});

describe("the balance meter", () => {
  const ogre = (over: Partial<MonsterData> = {}): MonsterData => ({
    name: "Bog Ogre",
    type: "giant",
    challenge_rating: 2,
    armor_class: 11,
    hit_points: 68,
    actions: [{ name: "Greatclub", desc: "Melee Attack Roll: +6, reach 5 ft. Hit: 13 (2d8 + 4) Bludgeoning damage." }],
    ...over,
  });

  it("calls an official-sized monster Fair", () => {
    const b = checkBalance(ogre());
    expect(b.verdict).toBe("fair");
    expect(b.estimate).toBe(2);
    expect(b.tip).toMatch(/^Right for CR 2/);
  });

  it("calls a tank Strong and says to cut its HP", () => {
    const b = checkBalance(ogre({ hit_points: 250 }));
    expect(b.verdict).toBe("strong");
    expect(b.tip).toMatch(/^Cut its HP to about \d+ \(now 250\), or call it CR \d+\./);
  });

  it("calls a soft hitter Weak and says to raise its damage", () => {
    const b = checkBalance(ogre({ challenge_rating: 6 }));
    expect(b.verdict).toBe("weak");
    expect(b.tip).toMatch(/^Raise its (damage|HP)/);
  });

  it("with no CR written, says which CR the numbers fit", () => {
    const b = checkBalance(ogre({ challenge_rating: null }));
    expect(b.verdict).toBeNull();
    expect(b.tip).toMatch(/^Its numbers fit CR 2\./);
  });

  it("shows the 3 closest official monsters, near its CR and same type first", () => {
    const list = closest(monsterStats(ogre()), 2, "giant");
    expect(list).toHaveLength(3);
    expect(list[0].name).toBe("Ogre");
    for (const s of list) expect(Math.abs(step(s.cr) - step(2))).toBeLessThanOrEqual(1);
  });
});

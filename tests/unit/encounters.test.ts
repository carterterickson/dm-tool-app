import { describe, expect, it } from "vitest";
import srd from "./fixtures/srd-monsters.json";
import { difficulty, formatFoes, groupCombatants, monsterInfo, parseFoes, parseGroup, partyProfile, roundCombatants, waves } from "@/features/encounters/encounter";
import { dnd5e } from "@/features/systems/dnd5e";
import { scripted } from "@/lib/dice";

const GOB = "00000000-0000-4000-8000-000000000900";
const goblin = monsterInfo(GOB, "Goblin Warrior", (srd as Record<string, unknown>)["goblin-warrior"] as Record<string, unknown>);

describe("encounter lines (F-04.05)", () => {
  it("reads and writes groups, waves and tactics", () => {
    const text = `4 × Goblin Warrior @lib:${GOB} (CR 1/4) — two shoot from the loft\n1 × Mill Wraith (CR 1, HP 27, AC 13, round 3) — rises from the millrace`;
    const groups = parseFoes(text);
    expect(groups).toEqual([
      { count: 4, name: "Goblin Warrior", libId: GOB, cr: 0.25, hp: null, ac: null, round: 1, tactics: "two shoot from the loft" },
      { count: 1, name: "Mill Wraith", libId: null, cr: 1, hp: 27, ac: 13, round: 3, tactics: "rises from the millrace" },
    ]);
    expect(formatFoes(groups)).toBe(text);
    expect(waves(groups)).toEqual([3]);
  });

  it("accepts loose hand-typed lines", () => {
    expect(parseGroup("3 bandits")).toMatchObject({ count: 3, name: "bandits", round: 1 });
    expect(parseGroup("Ogre")).toMatchObject({ count: 1, name: "Ogre" });
    expect(parseGroup("2x Half-Orc Brute (cr 2)")).toMatchObject({ count: 2, name: "Half-Orc Brute", cr: 2 });
    expect(parseGroup("   ")).toBeNull();
  });
});

describe("difficulty meter (T-04.05.02, 2024 XP budget)", () => {
  const groups = parseFoes(`4 × Goblin Warrior @lib:${GOB}\n1 × Mill Wraith (CR 1, round 3)`);

  it("adds every creature's XP and compares with the party's budget", () => {
    // Two level-3 PCs: Low 300, Moderate 450, High 800. 4 × 50 + 200 = 400 → Moderate.
    const d = difficulty(dnd5e, [3, 3], groups, { [GOB]: goblin });
    expect(d.spent).toBe(400);
    expect(d.budgets).toEqual([["Low", 300], ["Moderate", 450], ["High", 800]]);
    expect(d.difficulty).toBe("Moderate");
    expect(d.unrated).toEqual([]);
  });

  it("flags monsters it can't rate instead of guessing", () => {
    const d = difficulty(dnd5e, [3], parseFoes("2 × Something odd"), {});
    expect(d.spent).toBe(0);
    expect(d.unrated).toEqual(["Something odd"]);
  });

  it("leaves absent PCs out of the party", () => {
    const p = partyProfile([
      { name: "Rook", summary: "Human fighter 3", status: "active" },
      { name: "Mira", summary: "Tiefling warlock 4", status: "active" },
      { name: "Tamsin", summary: "Halfling rogue 3", status: "absent" },
      { name: "Old Bo", summary: "Dwarf cleric 5", status: "dead" },
    ]);
    expect(p).toEqual({ levels: [3, 4], absent: ["Tamsin"] });
  });
});

describe("send to initiative (T-04.05.04 to 06)", () => {
  it("numbers creatures after those already fighting and carries tactics", () => {
    const groups = parseFoes(`2 × Goblin Warrior @lib:${GOB} — flee at half HP\n1 × Mill Wraith (CR 1, HP 27, AC 13, round 3)`);
    const start = roundCombatants(groups, 1, { [GOB]: goblin }, [{ name: "Goblin Warrior 1", compendiumId: GOB }]);
    expect(start.map((c) => c.name)).toEqual(["Goblin Warrior 2", "Goblin Warrior 3"]);
    expect(start[0]).toMatchObject({ hp: 10, ac: 15, compendiumId: GOB, side: "foe" });
    expect(start[0].note).toContain("flee at half HP");
    const wave = roundCombatants(groups, 3, {}, []);
    expect(wave).toEqual([expect.objectContaining({ name: "Mill Wraith", hp: 27, ac: 13 })]);
  });

  it("rolls hit dice when asked", () => {
    // Goblin Warrior: 3d6. Faces 6, 6, 6 → 18.
    const [g] = groupCombatants({ count: 1, name: "Goblin Warrior", libId: GOB, cr: null, hp: null, ac: null, round: 1, tactics: "" }, goblin, 1, { rollHp: true, rng: scripted([6, 6, 6], 6) });
    expect(g).toMatchObject({ hp: 18, hpMax: 18 });
  });

  it("marks a guessed HP on custom monsters with no numbers", () => {
    const [c] = groupCombatants({ count: 1, name: "Shade", libId: null, cr: null, hp: null, ac: null, round: 1, tactics: "" }, undefined);
    expect(c).toMatchObject({ hp: 10, note: "HP is a guess: no stat block" });
  });
});

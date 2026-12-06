import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import fixtures from "./fixtures/srd-monsters.json";
import { StatBlock } from "@/features/compendium/stat-block";
import { abilityTitle, initiative, monsterCombatants, rechargeAbilities, saves, splitRolls, type MonsterData } from "@/features/compendium/monster";

const goblin = fixtures["goblin-warrior"] as unknown as MonsterData;
const dragon = fixtures["adult-red-dragon"] as unknown as MonsterData;

afterEach(cleanup);

describe("stat block from SRD data", () => {
  it("shows the exact SRD numbers for a Goblin Warrior", () => {
    render(<StatBlock m={goblin} />);
    const text = document.body.textContent!;
    expect(text).toContain("Small fey, chaotic neutral");
    expect(text).toContain("AC 15");
    expect(text).toContain("HP 10 (3d6)");
    expect(text).toContain("Skills Stealth +6");
    expect(text).toContain("Darkvision 60 ft., Passive Perception 9");
    expect(text).toContain("CR 1/4 (XP 50; PB +2)");
    expect(text).toContain("Nimble Escape.");
    expect(text).toContain("Hit: 5 (1d6 + 2) Slashing damage");
  });

  it("shows dragon saves, immunities, lair XP and recharge", () => {
    render(<StatBlock m={dragon} />);
    const text = document.body.textContent!;
    expect(text).toContain("AC 19");
    expect(text).toContain("HP 256 (19d12 + 133)");
    expect(text).toContain("CR 17 (XP 18,000, or 20,000 in lair; PB +6)");
    expect(text).toContain("Immunities Fire");
    expect(text).toContain("Fire Breath (Recharge 5–6).");
    expect(text).toContain("Legendary Resistance (3/Day, or 4/Day in Lair).");
    expect(saves(dragon)).toMatchObject({ dex: 6, wis: 7 });
  });

  it("never invents a printed initiative: SRD data falls back to Dex and says so", () => {
    expect(initiative(dragon)).toEqual({ modifier: 0, printed: false });
    render(<StatBlock m={dragon} />);
    expect(screen.getAllByText("Dex only").length).toBeGreaterThan(0);
    expect(initiative({ ...dragon, initiative: { modifier: 12, score: 22 } })).toEqual({ modifier: 12, printed: true });
  });

  it("makes attack and damage rolls clickable with the right formulas", () => {
    const onRoll = vi.fn();
    render(<StatBlock m={goblin} onRoll={onRoll} />);
    screen.getAllByRole("button", { name: "+4" })[0].click();
    expect(onRoll).toHaveBeenCalledWith("Scimitar attack", "1d20+4");
    screen.getAllByRole("button", { name: "1d6 + 2" })[0].click();
    expect(onRoll).toHaveBeenCalledWith("Scimitar damage", "1d6+2");
    expect(splitRolls("Hit: 13 (1d10 + 8) Slashing damage plus 5 (2d4) Fire damage.", "Rend").filter((p) => p.formula).map((p) => p.formula)).toEqual(["1d10+8", "2d4"]);
  });

  it("builds numbered combatants with SRD HP, AC and recharge", () => {
    const g = monsterCombatants("goblin", goblin, 3);
    expect(g.map((c) => c.name)).toEqual(["Goblin Warrior 1", "Goblin Warrior 2", "Goblin Warrior 3"]);
    expect(g[0]).toMatchObject({ hpMax: 10, ac: 15, initBonus: 2, dex: 15, group: "goblin:1" });
    expect(rechargeAbilities(dragon)).toEqual([{ name: "Fire Breath", min: 5, ready: true }]);
    expect(abilityTitle({ name: "Bite (Recharge 6)", desc: "" })).toBe("Bite (Recharge 6)");
  });
});

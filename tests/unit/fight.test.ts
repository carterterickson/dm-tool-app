import { describe, expect, it } from "vitest";
import { current, emptyCombat, makeCombatant, reduce } from "@/features/combat/combat";
import { defaultGrid, hexAt, hexCenter } from "@/features/maps/geometry";
import { baseName, bloodLevel, fightDifficulty, freeSpot, joinFight, letterNames, nudge, sizeCells, tvTurns } from "@/features/maps/fight";

describe("fight on the map", () => {
  it("letters look-alikes like D&D Beyond", () => {
    expect(letterNames([], "Ghoul", 1)).toEqual({ names: ["Ghoul"], renames: [] });
    expect(letterNames([], "Ghoul", 3).names).toEqual(["Ghoul A", "Ghoul B", "Ghoul C"]);
    // A second ghoul turns the first into Ghoul A.
    expect(letterNames(["Ghoul", "Wren"], "Ghoul", 1)).toEqual({ names: ["Ghoul B"], renames: [{ from: "Ghoul", to: "Ghoul A" }] });
    expect(letterNames(["Ghoul A", "Ghoul B"], "Ghoul", 2).names).toEqual(["Ghoul C", "Ghoul D"]);
    // Gaps are filled first.
    expect(letterNames(["Ghoul B"], "Ghoul", 1).names).toEqual(["Ghoul A"]);
    expect(baseName("Ghoul C")).toBe("Ghoul");
    expect(baseName("Goblin 2")).toBe("Goblin");
  });

  it("sizes tokens from the creature", () => {
    expect(sizeCells("Medium")).toBe(1);
    expect(sizeCells("Large")).toBe(2);
    expect(sizeCells("Huge")).toBe(3);
    expect(sizeCells("Gargantuan")).toBe(4);
    expect(sizeCells(undefined)).toBe(1);
  });

  it("puts new tokens in free spots, not on top of each other", () => {
    const g = defaultGrid();
    const bounds = { width: 1400, height: 1050 };
    const first = freeSpot({ tokens: [] }, g, { x: 700, y: 500 }, 1, bounds);
    expect(first).toEqual({ x: 735, y: 525 });
    const tok = (p: { x: number; y: number }, cells = 1) => ({ id: "x", name: "x", side: "foe" as const, cells, ...p });
    const second = freeSpot({ tokens: [tok(first)] }, g, { x: 700, y: 500 }, 1, bounds);
    expect(second).not.toEqual(first);
    expect(Math.max(Math.abs(second.x - first.x), Math.abs(second.y - first.y))).toBe(70);
  });

  it("joins a pack of ghouls: lettered, linked, placed apart", () => {
    const g = defaultGrid();
    let combat = reduce(emptyCombat(), { type: "add", combatants: [{ name: "Ghoul", side: "foe", hpMax: 22 }] });
    const j = joinFight({ tokens: [] }, combat, g, { x: 300, y: 300 }, { width: 1400, height: 1050 }, [
      { name: "Ghoul", side: "foe", hpMax: 22 },
      { name: "Ghoul", side: "foe", hpMax: 22 },
    ], { cells: 1 });
    expect(j.combatants.map((c) => c.name)).toEqual(["Ghoul B", "Ghoul C"]);
    expect(j.renames).toEqual([{ id: combat.combatants[0].id, name: "Ghoul A" }]);
    expect(j.tokens.map((t) => t.combatantId)).toEqual(j.combatants.map((c) => c.id));
    expect(new Set(j.tokens.map((t) => `${t.x},${t.y}`)).size).toBe(2);
    combat = reduce(combat, { type: "add", combatants: j.combatants });
    expect(combat.combatants.map((c) => c.id)).toContain(j.combatants[0].id);
  });

  it("players see how bloody, never how many HP", () => {
    expect(bloodLevel(22, 22)).toBe(0);
    expect(bloodLevel(20, 22)).toBe(1);
    expect(bloodLevel(16, 22)).toBe(2);
    expect(bloodLevel(11, 22)).toBe(3);
    expect(bloodLevel(5, 22)).toBe(4);
    expect(bloodLevel(0, 22)).toBe(5);
  });

  it("TV turn flags skip hidden and fogged creatures", () => {
    const a = makeCombatant({ name: "Wren", side: "pc", init: 15, hpMax: 20 });
    const b = makeCombatant({ name: "Ghoul A", side: "foe", init: 12, hpMax: 22 });
    const c = makeCombatant({ name: "Ghoul B", side: "foe", init: 9, hpMax: 22 });
    const combat = { ...emptyCombat(), round: 1, turn: 0, combatants: [a, b, c] };
    const visible = [{ id: "t1", combatantId: a.id, color: "#00f" }, { id: "t2", combatantId: b.id, color: "#f00" }];
    const all = [...visible, { combatantId: c.id }];
    expect(tvTurns(combat, visible, all).map((t) => [t.name, t.active])).toEqual([["Wren", true], ["Ghoul A", false]]);
    expect(tvTurns({ ...combat, turn: -1 }, visible, all)).toEqual([]);
    // A downed foe drops off the players' flags.
    const down = { ...combat, combatants: [a, { ...b, hp: 0 }, c] };
    expect(tvTurns(down, visible, all).map((t) => t.name)).toEqual(["Wren"]);
    // Ghoul A's turn: it leads, then the round wraps to Wren.
    expect(tvTurns({ ...combat, turn: 1 }, visible, all).map((t) => [t.name, t.active])).toEqual([["Ghoul A", true], ["Wren", false]]);
  });

  it("arrow keys move a token one square or hex", () => {
    const g = defaultGrid();
    expect(nudge(g, { x: 105, y: 105, cells: 1 }, "right")).toEqual({ x: 175, y: 105 });
    expect(nudge(g, { x: 105, y: 105, cells: 1 }, "up")).toEqual({ x: 105, y: 35 });
    const h = { ...g, type: "hex" as const };
    const at = hexCenter(h, 3, 2);
    expect(hexAt(h, nudge(h, { ...at, cells: 1 }, "right"))).toEqual({ q: 4, r: 2 });
    const up = hexAt(h, nudge(h, { ...at, cells: 1 }, "up"));
    expect(up.r).toBe(1);
    expect(Math.abs(hexCenter(h, up.q, up.r).x - at.x)).toBeLessThanOrEqual(h.size / 2 + 0.01);
  });

  it("rates the foes still standing against the party's 2024 budget", () => {
    const g = (n: string, cr: number | null, hp = 22) => makeCombatant({ name: n, side: "foe", hpMax: 22, hp, cr });
    const combat = { ...emptyCombat(), combatants: [g("Ghoul A", 1), g("Ghoul B", 1), g("Ghoul C", 1, 0), g("Thing", null)] };
    // Two CR 1 ghouls = 400 XP; four level-3 PCs: Low 600, Moderate 900, High 1600.
    const d = fightDifficulty(combat, [3, 3, 3, 3]);
    expect(d.spent).toBe(400);
    expect(d.difficulty).toBe("Low");
    expect(d.unrated).toEqual(["Thing"]);
    expect(fightDifficulty(combat, [1, 1]).difficulty).toBe("Beyond High");
  });

  it("an arrival still waiting to roll initiative gets no turn", () => {
    const a = makeCombatant({ name: "Wren", side: "pc", init: 15, hpMax: 20 });
    const b = makeCombatant({ name: "Ghoul A", side: "foe", init: 12, hpMax: 22 });
    let s = reduce({ ...emptyCombat(), combatants: [a, b] }, { type: "start" });
    s = reduce(s, { type: "add", combatants: [{ name: "Ghoul B", side: "foe", hpMax: 22 }] });
    s = reduce(s, { type: "next" });
    expect(current(s)?.name).toBe("Ghoul A");
    s = reduce(s, { type: "next" });
    expect([current(s)?.name, s.round]).toEqual(["Wren", 2]);
  });
});


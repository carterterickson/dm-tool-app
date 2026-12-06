import { describe, expect, it } from "vitest";
import { current, emptyCombat, order, parseHpInput, reduce, type CombatState } from "@/features/combat/combat";
import { scripted, seeded } from "@/lib/dice";

function setup(): CombatState {
  let s = emptyCombat();
  s = reduce(s, {
    type: "add",
    combatants: [
      { id: "rook", name: "Rook", side: "pc", init: 15, dex: 14, hpMax: 30 },
      { id: "mira", name: "Mira", side: "pc", init: 12, dex: 16, hpMax: 20 },
      { id: "g1", name: "Goblin 1", side: "foe", init: 15, dex: 15, hpMax: 10, group: "goblin" },
      { id: "g2", name: "Goblin 2", side: "foe", init: 15, dex: 15, hpMax: 10, group: "goblin" },
    ],
  });
  return s;
}

describe("combat tracker", () => {
  it("orders by initiative, then Dex, then PCs first, then name", () => {
    const s = setup();
    expect(order(s).map((c) => c.id)).toEqual(["g1", "g2", "rook", "mira"]);
  });

  it("advances turns, wraps rounds and skips defeated foes", () => {
    let s = reduce(setup(), { type: "start" });
    expect(current(s)!.id).toBe("g1");
    s = reduce(s, { type: "damage", id: "g2", amount: 12 });
    s = reduce(s, { type: "next" });
    expect(current(s)!.id).toBe("rook");
    s = reduce(s, { type: "next" });
    s = reduce(s, { type: "next" });
    expect(s.round).toBe(2);
    expect(current(s)!.id).toBe("g1");
    s = reduce(s, { type: "prev" });
    expect(current(s)!.id).toBe("mira");
    expect(s.round).toBe(1);
  });

  it("soaks damage with temp HP first and keeps the higher temp HP", () => {
    let s = reduce(setup(), { type: "temp", id: "rook", amount: 5 });
    s = reduce(s, { type: "temp", id: "rook", amount: 3 });
    s = reduce(s, { type: "damage", id: "rook", amount: 8 });
    const r = s.combatants.find((c) => c.id === "rook")!;
    expect(r.temp).toBe(0);
    expect(r.hp).toBe(27);
  });

  it("drops a PC to 0, counts death saves from damage and kills on massive damage", () => {
    let s = reduce(setup(), { type: "damage", id: "mira", amount: 25 });
    let m = s.combatants.find((c) => c.id === "mira")!;
    expect(m.hp).toBe(0);
    expect(m.dead).toBeFalsy();
    expect(m.conditions.map((c) => c.name)).toContain("Unconscious");
    s = reduce(s, { type: "damage", id: "mira", amount: 3, crit: true });
    m = s.combatants.find((c) => c.id === "mira")!;
    expect(m.deathSaves.fail).toBe(2);
    s = reduce(s, { type: "damage", id: "mira", amount: 20 });
    expect(s.combatants.find((c) => c.id === "mira")!.dead).toBe(true);
  });

  it("kills outright when leftover damage is at least max HP", () => {
    const s = reduce(setup(), { type: "damage", id: "mira", amount: 40 });
    expect(s.combatants.find((c) => c.id === "mira")!.dead).toBe(true);
  });

  it("death saves: 20 wakes with 1 HP, 3 successes stabilise, healing clears", () => {
    let s = reduce(setup(), { type: "damage", id: "mira", amount: 20 });
    s = reduce(s, { type: "deathSave", id: "mira", result: "crit" });
    expect(s.combatants.find((c) => c.id === "mira")!.hp).toBe(1);
    s = reduce(s, { type: "damage", id: "mira", amount: 1 });
    for (let i = 0; i < 3; i++) s = reduce(s, { type: "deathSave", id: "mira", result: "success" });
    expect(s.combatants.find((c) => c.id === "mira")!.stable).toBe(true);
    s = reduce(s, { type: "heal", id: "mira", amount: 5 });
    const m = s.combatants.find((c) => c.id === "mira")!;
    expect(m.hp).toBe(5);
    expect(m.conditions.some((c) => c.name === "Unconscious")).toBe(false);
  });

  it("asks for a concentration save at DC max(10, half damage), capped at 30", () => {
    let s = reduce(setup(), { type: "concentrate", id: "rook", spell: "Bless" });
    s = reduce(s, { type: "damage", id: "rook", amount: 7 });
    expect(s.prompt?.dc).toBe(10);
    s = reduce(s, { type: "concentrationResult", id: "rook", kept: false });
    expect(s.combatants.find((c) => c.id === "rook")!.concentration).toBeNull();
    s = reduce(s, { type: "update", id: "rook", patch: { hp: 200, hpMax: 200 } });
    s = reduce(s, { type: "concentrate", id: "rook", spell: "Bless" });
    s = reduce(s, { type: "damage", id: "rook", amount: 90 });
    expect(s.prompt?.dc).toBe(30);
  });

  it("expires timed conditions at the end of the creature's turn", () => {
    let s = reduce(setup(), { type: "addCondition", id: "g1", condition: { name: "Frightened", rounds: 1, ends: "end" } });
    s = reduce(s, { type: "start" });
    expect(s.combatants.find((c) => c.id === "g1")!.conditions).toHaveLength(1);
    s = reduce(s, { type: "next" });
    expect(s.combatants.find((c) => c.id === "g1")!.conditions).toHaveLength(0);
  });

  it("rolls recharge at the start of the monster's turn", () => {
    let s = reduce(emptyCombat(), {
      type: "add",
      combatants: [{ id: "d", name: "Dragon", side: "foe", init: 20, hpMax: 200, recharge: [{ name: "Fire Breath", min: 5, ready: false }] }],
    });
    s = reduce(s, { type: "start", rng: scripted([5], 6) });
    expect(s.combatants[0].recharge[0].ready).toBe(true);
  });

  it("rolls one initiative per monster group, keeps PC rolls", () => {
    let s = reduce(setup(), { type: "update", id: "g1", patch: { init: null } });
    s = reduce(s, { type: "update", id: "g2", patch: { init: null } });
    s = reduce(s, { type: "rollInit", rng: seeded(7) });
    const [g1, g2] = ["g1", "g2"].map((id) => s.combatants.find((c) => c.id === id)!.init);
    expect(g1).toBe(g2);
    expect(s.combatants.find((c) => c.id === "rook")!.init).toBe(15);
  });
});

describe("HP math box", () => {
  it("reads damage, heals, temp HP, dice, resistance and vulnerability", () => {
    expect(parseHpInput("-14")).toMatchObject({ kind: "damage", amount: 14 });
    expect(parseHpInput("14")).toMatchObject({ kind: "damage", amount: 14 });
    expect(parseHpInput("+8")).toMatchObject({ kind: "heal", amount: 8 });
    expect(parseHpInput("t5")).toMatchObject({ kind: "temp", amount: 5 });
    expect(parseHpInput("+2d4+2", scripted([3, 4], 4))).toMatchObject({ kind: "heal", amount: 9 });
    expect(parseHpInput("15/2")).toMatchObject({ kind: "damage", amount: 7 });
    expect(parseHpInput("15x2")).toMatchObject({ kind: "damage", amount: 30 });
    expect(parseHpInput("goblin")).toBeNull();
  });
});

import srdNames from "./fixtures/srd-monster-names.json";
import { quickEncounter, quickNpc, quickPlace, quickRumor } from "@/features/lifeline/tables";

describe("off-script lifeline", () => {
  it("only suggests encounters with monsters that exist in the 2024 SRD", async () => {
    const { ENCOUNTER_MONSTERS } = await import("@/features/lifeline/tables");
    for (const m of ENCOUNTER_MONSTERS) expect(srdNames).toContain(m);
  });
  it("generates complete NPCs, places and rumors", () => {
    const rng = seeded(3);
    const n = quickNpc(rng);
    expect(n.name.split(" ")).toHaveLength(2);
    expect(n.role && n.want && n.quirk && n.voice).toBeTruthy();
    expect(quickPlace(rng).aspects).toHaveLength(3);
    expect(quickRumor(rng, { npcs: ["Ysolde"], places: ["Mill"] })).not.toMatch(/\{/);
    expect(quickEncounter(rng, 1).monsters.length).toBeGreaterThan(0);
  });
});

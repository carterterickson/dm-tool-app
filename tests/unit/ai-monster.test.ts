import { describe, expect, it } from "vitest";
import { buildMonster, draftSchema, fillNumbers, validateMonster, type Draft } from "@/features/ai/monster-draft";
import { CRS, crRow } from "@/features/compendium/scaling";

const hag: Draft = {
  name: "Mirewife",
  size: "Medium",
  type: "fey",
  alignment: "neutral evil",
  role: "controller",
  look: "A hunched woman draped in pondweed. Her mouth never moves when she speaks.",
  speed: "30 ft., swim 30 ft.",
  senses: "darkvision 60 ft.",
  languages: "Common, Sylvan",
  damage_resistances: ["cold"],
  damage_immunities: [],
  condition_immunities: ["charmed"],
  traits: [{ name: "Stolen Voices", desc: "It can mimic any voice it has stolen. A creature hearing it must succeed on a DC 99 Wisdom save or believe it." }],
  attack: { name: "Rotten Claw", ranged: false, damage_type: "slashing", rider: "The target can't speak until the end of its next turn." },
  signature: { name: "Voice Theft", save: "Charisma", area: "one creature it can see within 30 feet", damage_type: "psychic", effect: "The target loses its voice for 1 hour." },
  bonus_actions: [],
  reactions: [{ name: "Echo", desc: "When hit, it deals 13 (3d8) thunder damage to the attacker." }],
  lair_actions: [],
};

describe("draftSchema", () => {
  it("accepts a full draft", () => {
    expect(draftSchema.safeParse(hag).success).toBe(true);
  });
});

describe("fillNumbers", () => {
  it("replaces numbers the model slipped in with the computed ones", () => {
    expect(fillNumbers("DC 99 Wisdom", 14, 6)).toBe("DC 14 Wisdom");
    expect(fillNumbers("deals 13 (3d8) thunder", 14, 6)).toBe("deals some thunder");
    expect(fillNumbers("a {dc} save, {hit} to hit", 14, 6)).toBe("a 14 save, +6 to hit");
  });
});

describe("buildMonster", () => {
  it("makes a stat block whose numbers match CR 5", () => {
    const m = buildMonster(hag, 5);
    expect(m.name).toBe("Mirewife");
    expect(m.challenge_rating).toBe(5);
    expect(m.speed).toEqual({ walk: "30 ft.", swim: "30 ft." });
    expect(m.special_abilities?.[0].desc).toContain(`DC ${crRow(5).dc + 1}`);
    expect(m.actions?.some((a) => a.name === "Voice Theft (Recharge 5–6)" && a.desc.startsWith("One creature"))).toBe(true);
    expect(validateMonster(m, 5).every((c) => c.ok)).toBe(true);
  });
  it("stays balanced at every CR from 1 to 20 with every role", () => {
    for (const role of ["brute", "skirmisher", "artillery", "controller"] as const)
      for (const cr of CRS.filter((c) => c >= 1 && c <= 20)) {
        const bad = validateMonster(buildMonster({ ...hag, role }, cr), cr).filter((c) => !c.ok);
        expect(bad, `${role} CR ${cr}`).toEqual([]);
      }
  });
  it("flags a stat block that is off target", () => {
    const m = { ...buildMonster(hag, 5), hit_points: 400, armor_class: 25 };
    const bad = validateMonster(m, 5).filter((c) => !c.ok).map((c) => c.label);
    expect(bad).toEqual(expect.arrayContaining(["Armor Class", "Hit points"]));
  });
});

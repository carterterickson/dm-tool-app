import { describe, expect, it } from "vitest";
import { derive, readSheet } from "@/features/players/sheet5e/derive";
import { heal, limitedFeatures, longRest, setTemp, shortRest, shortRestBack, slotRows, takeDamage } from "@/features/players/sheet5e/limited";
import { budgetOfTime, turn5e, turnSpells } from "@/features/players/sheet5e/turn5e";
import type { SpellDetail } from "@/features/players/sheet5e/types";
import { moveLeft } from "@/features/players/turn-math";

const base = { scores: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 }, background: "soldier" };
const fighter = readSheet({ ...base, species: "human", cls: "fighter", level: 5, subclass: "champion", attacks: [{ name: "Longsword", ability: "str", prof: true, dice: "1d8", type: "slashing", range: "", notes: "" }] });
const mira = readSheet({
  species: "tiefling", sub: "fiendish-legacy-infernal", cls: "warlock", level: 3, subclass: "fiend-patron", background: "sage",
  scores: { str: 8, dex: 14, con: 14, int: 12, wis: 10, cha: 17 },
  spells: [{ name: "Eldritch Blast", level: 0, source: "Warlock" }, { name: "Misty Step", level: 2, source: "Warlock" }],
  hp: 19, hitDiceUsed: 1, slotsUsed: [0, 1],
});
const detail = (x: Partial<SpellDetail> & { name: string }): SpellDetail => ({ level: 0, school: "", time: "Action", range: "", components: "", duration: "", ritual: false, attack: "", save: "", area: "", damage: "", heal: "", text: "", higher: "", ...x });
const details: Record<string, SpellDetail> = {
  "eldritch blast": detail({ name: "Eldritch Blast", attack: "Ranged spell attack", damage: "1d10 Force", range: "120 feet", text: "Make a ranged spell attack.", higher: "Cantrip Upgrade. The spell creates two beams at level 5" }),
  "misty step": detail({ name: "Misty Step", level: 2, time: "Bonus Action", range: "Self" }),
  "hellish rebuke": detail({ name: "Hellish Rebuke", level: 1, time: "Reaction, which you take in response to taking damage", save: "Dexterity", damage: "2d10 Fire" }),
};

describe("My turn from the full sheet (card #496)", () => {
  it("leaves Magic spells out for a fighter and adds class actions with their uses", () => {
    const d = derive(fighter);
    const t = turn5e(fighter, d, turnSpells(fighter, d, details));
    expect(t.action.find((o) => o.name === "Magic")?.spells).toBeUndefined();
    expect(t.action.find((o) => o.name === "Attack")?.rows?.[0]).toBe("Longsword: +6 to hit, 1d8 + 3 slashing");
    expect(t.action.find((o) => o.name === "Attack")?.extra).toMatch(/attack 2 times/);
    expect(t.bonus.find((o) => o.name === "Second Wind")?.use).toBe("second-wind");
    expect(t.free.find((o) => o.name === "Action Surge")).toMatchObject({ use: "action-surge", grants: { action: 1 } });
  });

  it("puts a caster's spells on the card their casting time uses, with what to roll", () => {
    const d = derive(mira);
    const spells = turnSpells(mira, d, details);
    expect(spells.map((s) => s.name)).toEqual(expect.arrayContaining(["Eldritch Blast", "Misty Step", "Hellish Rebuke", "Thaumaturgy"]));
    const eb = spells.find((s) => s.name === "Eldritch Blast")!;
    expect(eb).toMatchObject({ budget: "action", check: "+5 to hit", roll: "1 beam, 1d10 Force each" });
    const rebuke = spells.find((s) => s.name === "Hellish Rebuke")!;
    expect(rebuke).toMatchObject({ budget: "reaction", check: "DC 13 Dexterity save", roll: "2d10 Fire", freeKey: "free-Hellish Rebuke" });
    const t = turn5e(mira, d, spells);
    expect(t.action.find((o) => o.name === "Magic")?.spells).toBe("action");
    expect(t.bonus.find((o) => o.spells === "bonus")?.hint).toBe("Misty Step");
    expect(t.reaction.find((o) => o.spells === "reaction")?.hint).toBe("Hellish Rebuke");
  });

  it("scales cantrip dice with level", () => {
    const high = readSheet({ ...mira, level: 11 });
    const sf = turnSpells(high, derive(high), { "sacred flame": detail({ name: "Sacred Flame", save: "Dexterity", damage: "1d8 Radiant" }) });
    expect(budgetOfTime("Bonus Action")).toBe("bonus");
    expect(sf.length).toBeGreaterThan(0);
    const fake = readSheet({ ...high, spells: [{ name: "Sacred Flame", level: 0, source: "" }] });
    expect(turnSpells(fake, derive(fake), { "sacred flame": detail({ name: "Sacred Flame", save: "Dexterity", damage: "1d8 Radiant" }) }).find((s) => s.name === "Sacred Flame")?.roll).toBe("3d8 Radiant");
  });
});

describe("limited uses and rests (card #496)", () => {
  it("lists limited features with when they come back", () => {
    const d = derive(fighter);
    const f = limitedFeatures(fighter, d);
    expect(f.find((x) => x.key === "second-wind")).toMatchObject({ max: 3, reset: "long", shortBack: 1 });
    expect(f.find((x) => x.key === "action-surge")).toMatchObject({ max: 1, reset: "short" });
    const m = limitedFeatures(mira, derive(mira));
    expect(m.map((x) => x.key)).toEqual(expect.arrayContaining(["magical-cunning", "free-Hellish Rebuke"]));
  });

  it("short rest heals by hit dice and gives back pact slots and short-rest uses", () => {
    const d = derive(mira);
    expect(slotRows(mira, d)).toEqual([{ level: 2, max: 2, used: 1 }]);
    expect(shortRestBack(mira, d)).toContain("Pact slots");
    const after = shortRest(mira, d, { dice: 1, healed: 7 });
    expect(after.hp).toBe(24);
    expect(after.hitDiceUsed).toBe(2);
    expect(after.slotsUsed).toEqual([]);
    const tired = readSheet({ ...fighter, uses: { "second-wind": 2, "action-surge": 1 } });
    const r = shortRest(tired, derive(tired), { dice: 0, healed: 0 });
    expect(r.uses).toEqual({ "second-wind": 1 });
  });

  it("long rest brings everything back and drops one level of Exhaustion", () => {
    const worn = readSheet({ ...mira, exhaustion: 2, temp: 4, uses: { "magical-cunning": 1 } });
    const r = longRest(worn, derive(worn));
    expect(r).toMatchObject({ hp: 24, temp: 0, hitDiceUsed: 0, uses: {}, slotsUsed: [], exhaustion: 1 });
  });

  it("damage takes temp HP first; healing caps at max; temp HP keep the higher", () => {
    const d = derive(mira);
    const withTemp = setTemp(mira, 5);
    const hit = takeDamage(withTemp, d, 8);
    expect(hit).toMatchObject({ temp: 0, hp: 16 });
    expect(takeDamage(mira, d, 50).hp).toBe(0);
    expect(heal(hit, derive(hit), 100).hp).toBe(24);
    expect(setTemp(withTemp, 3).temp).toBe(5);
  });

  it("movement: Dash adds the speed again", () => {
    const s = { used: [{ budget: "action" as const, name: "Dash" }], extra: { action: 0, bonus: 0, reaction: 0 }, moved: 35 };
    expect(moveLeft(30, s)).toEqual({ max: 60, moved: 35, left: 25 });
    expect(moveLeft(30, { ...s, used: [] })).toEqual({ max: 30, moved: 30, left: 0 });
  });
});

describe("review fixes (PR 526)", () => {
  it("spending a higher slot first never leaves gaps (a gap fails the live save)", async () => {
    const { withSlot } = await import("@/features/players/sheet5e/limited");
    expect(withSlot([], 2, 1)).toEqual([0, 1]);
    expect(withSlot([1], 3, 2)).toEqual([1, 0, 2]);
    expect(withSlot([0, 2], 2, -1)).toEqual([0, 0]);
  });
  it("an older sheet's hand-written features carry into the full sheet", async () => {
    const { initialSheet } = await import("@/features/players/sheet5e/initial");
    const s = initialSheet({ stats: {}, spells: [], features: "Lucky Coin: reroll once a day\nGrudge against the Tide Guild" });
    expect(s.extraFeatures).toEqual([
      { name: "Lucky Coin", text: "reroll once a day" },
      { name: "Grudge against the Tide Guild", text: "" },
    ]);
  });
  it("an older sheet's typed save bonuses stay set by hand, and their notes are kept", async () => {
    const { initialSheet } = await import("@/features/players/sheet5e/initial");
    const s = initialSheet({ stats: { saves: "Str +5, Con +4, adv. vs poison" }, spells: [] });
    const d = derive(s);
    expect(d.saves.str.bonus).toBe(5);
    expect(d.saves.con.bonus).toBe(4);
    expect(d.saves.dex.bonus).toBe(0);
    expect(s.extraFeatures[0].name).toBe("Save notes");
    expect(s.extraFeatures[0].text).toContain("poison");
  });
  it("a short rest with no hit dice spent heals nothing", () => {
    const s = readSheet({ cls: "fighter", level: 3, scores: { str: 16, dex: 12, con: 14, int: 8, wis: 10, cha: 10 }, hp: 5 });
    const d = derive(s);
    expect(shortRest(s, d, { dice: 0, healed: 12 }).hp).toBe(5);
    expect(shortRest(s, d, { dice: 1, healed: 7 }).hp).toBe(12);
  });
  it("a monk without armor moves faster (Unarmored Movement)", () => {
    const monk = readSheet({ cls: "monk", level: 2, species: "human", scores: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 8 } });
    expect(derive(monk).speed).toBe(40);
    expect(derive({ ...monk, armor: "Leather Armor" }).speed).toBe(30);
  });
  it("species spells keep their own spell level and free casts (Forest Gnome)", () => {
    const g = readSheet({ cls: "fighter", level: 1, species: "gnome", sub: "gnomish-lineage-forest-gnome", scores: { str: 14, dex: 12, con: 14, int: 12, wis: 10, cha: 8 } });
    const d = derive(g);
    const swa = d.autoSpells.find((x) => x.name === "Speak with Animals");
    expect(swa?.level).toBe(1);
    expect(swa?.uses).toBe(2);
    expect(limitedFeatures(g, d).find((f) => f.key === "free-Speak with Animals")?.max).toBe(2);
  });
});

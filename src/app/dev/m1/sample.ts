// Sample data for the M1 preview pages (no database). Monster data is real SRD 5.2.1 (CC-BY-4.0).
import srd from "../../../../tests/unit/fixtures/srd-monsters.json";
import type { CombatState } from "@/features/combat/combat";
import { monsterCombatants, type MonsterData } from "@/features/compendium/monster";
import type { SearchEntry } from "@/features/lore/search";
import type { StoryRow } from "@/features/sessions/prep";

export const W = "00000000-0000-4000-8000-000000000001";
export const C = "00000000-0000-4000-8000-000000000002";
export const S = "00000000-0000-4000-8000-000000000003";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const worlds = [{ id: W, name: "The Shattered Coast", archived_at: null, campaigns: [{ id: C, name: "Salt and Ash", archived_at: null }] }];

const e = (n: number, name: string, type: string, summary: string, extra: Partial<SearchEntry> = {}): SearchEntry => ({
  id: id(n), name, type, summary, aliases: [], tags: [], status: "", campaign_id: null, ...extra,
});

export const index: SearchEntry[] = [
  e(10, "Ysolde Varn", "npc", "Harbormaster of Duskport. Owes the Tide Guild.", { aliases: ["The Grey Lady"], tags: ["duskport", "tide-guild"], status: "alive" }),
  e(11, "Brann Kettle", "npc", "Innkeeper of the Drowned Eel, hears everything", { tags: ["duskport"], status: "alive" }),
  e(12, "Captain Marrow", "npc", "Smuggler captain with a debt to settle", { tags: ["smugglers"], status: "missing" }),
  e(20, "Duskport", "location", "Fog-bound harbor town on stilts", { tags: ["duskport", "coast"] }),
  e(21, "The Drowned Eel", "location", "Low-ceilinged tavern over the water", { tags: ["duskport"] }),
  e(22, "Saltmarsh Mill", "location", "Burned-out tide mill on the marsh edge", { status: "ruined" }),
  e(30, "The Tide Guild", "faction", "Dockworkers' guild turned protection racket", { tags: ["tide-guild"] }),
  e(40, "Lantern of Low Tide", "item", "A brass lantern that shows drowned things"),
  e(50, "Rook", "pc", "Human fighter 3", { campaign_id: C }),
  e(51, "Mira", "pc", "Tiefling warlock 3", { campaign_id: C }),
  e(52, "Tamsin", "pc", "Halfling rogue 3", { campaign_id: C }),
  e(60, "Who burned the mill?", "thread", "", { campaign_id: C, status: "hot" }),
  e(61, "The missing tax ledger", "thread", "", { campaign_id: C, status: "open" }),
  e(62, "Mira's patron is watching", "thread", "", { campaign_id: C, status: "open" }),
  e(70, "Ysolde set the fire to hide the guild's ledger", "secret", "", { campaign_id: C, status: "hidden" }),
  e(71, "Captain Marrow is alive and hiding in the marsh", "secret", "", { campaign_id: C, status: "hinted" }),
  e(72, "The Lantern shows the drowned town under the bay", "secret", "", { campaign_id: C, status: "hidden" }),
  e(80, "Scorched ledger page in the mill ashes", "clue", "", { campaign_id: C, status: "found" }),
  e(81, "Ysolde's boots smell of lamp oil", "clue", "", { campaign_id: C, status: "unfound" }),
];

export const story: StoryRow[] = [
  { id: id(50), name: "Rook", type: "pc", status: "active", summary: "Human fighter 3", fields: { player: "Sam", ac: "18", hp_max: "31", init: "1", passive: "13", hook: "His brother signed on with the Tide Guild." } },
  { id: id(51), name: "Mira", type: "pc", status: "active", summary: "Tiefling warlock 3", fields: { player: "Jo", ac: "13", hp_max: "21", init: "2", passive: "11", hook: "Her patron wants the Lantern." } },
  { id: id(52), name: "Tamsin", type: "pc", status: "absent", summary: "Halfling rogue 3", fields: { player: "Alex", ac: "15", hp_max: "20", init: "4", passive: "15" } },
  { id: id(60), name: "Who burned the mill?", type: "thread", status: "hot", summary: "", fields: { last_session: "4" } },
  { id: id(61), name: "The missing tax ledger", type: "thread", status: "open", summary: "", fields: { last_session: "1" } },
  { id: id(62), name: "Mira's patron is watching", type: "thread", status: "open", summary: "", fields: { last_session: "3" } },
  { id: id(70), name: "Ysolde set the fire to hide the guild's ledger", type: "secret", status: "hidden", summary: "", fields: { importance: "3" } },
  { id: id(71), name: "Captain Marrow is alive and hiding in the marsh", type: "secret", status: "hinted", summary: "", fields: { importance: "2" } },
  { id: id(72), name: "The Lantern shows the drowned town under the bay", type: "secret", status: "hidden", summary: "", fields: { importance: "2" } },
  { id: id(80), name: "Scorched ledger page in the mill ashes", type: "clue", status: "found", summary: "", fields: { secret: id(70) } },
  { id: id(81), name: "Ysolde's boots smell of lamp oil", type: "clue", status: "unfound", summary: "", fields: { secret: id(70) } },
];

export const monsters = srd as unknown as Record<string, MonsterData>;
export const ruleEntries = {
  [id(900)]: { id: id(900), kind: "creature", name: "Goblin Warrior", data: srd["goblin-warrior"] as unknown as Record<string, unknown>, source: "System Reference Document 5.2.1" },
  [id(901)]: { id: id(901), kind: "creature", name: "Adult Red Dragon", data: srd["adult-red-dragon"] as unknown as Record<string, unknown>, source: "System Reference Document 5.2.1" },
};

export function sampleCombat(): CombatState {
  const goblins = monsterCombatants(id(900), monsters["goblin-warrior"], 3).map((c, i) => ({ ...c, id: `g${i}`, init: [14, 14, 14][i] }));
  return {
    round: 2,
    turn: 1,
    log: [],
    prompt: null,
    combatants: [
      { id: "rook", name: "Rook", side: "pc", init: 17, initBonus: 1, dex: 12, ac: 18, hp: 24, hpMax: 31, temp: 5, conditions: [], concentration: null, deathSaves: { success: 0, fail: 0 }, recharge: [], entityId: id(50) },
      { id: "mira", name: "Mira", side: "pc", init: 15, initBonus: 2, dex: 14, ac: 13, hp: 9, hpMax: 21, temp: 0, conditions: [{ name: "Frightened", rounds: 1, ends: "end" }], concentration: "Hex", deathSaves: { success: 0, fail: 0 }, recharge: [], entityId: id(51) },
      ...goblins.map((g, i) => ({
        id: g.id!, name: g.name, side: "foe" as const, init: g.init!, initBonus: g.initBonus ?? 0, dex: g.dex ?? 10, ac: g.ac ?? null,
        hp: [10, 4, 0][i], hpMax: g.hpMax ?? 10, temp: 0, conditions: i === 1 ? [{ name: "Prone" }] : [], concentration: null,
        deathSaves: { success: 0, fail: 0 }, recharge: [], compendiumId: g.compendiumId, group: g.group,
      })),
    ],
  };
}

export const prepText = {
  sections: [
    { key: "strong_start", title: "Strong start", hint: "", items: [{ id: "a", text: "Fire bells ring as the party docks: @[The Drowned Eel](" + id(21) + ") is ablaze.", done: true }] },
    { key: "scenes", title: "Potential scenes", hint: "", items: [
      { id: "b", text: "@[Ysolde Varn](" + id(10) + ") offers a reward to 'find the arsonist'", done: true },
      { id: "c", text: "Goblin scavengers in the mill ruins", done: false },
      { id: "d", text: "Tide Guild thugs lean on @[Brann Kettle](" + id(11) + ")", done: false },
    ] },
    { key: "monsters", title: "Relevant monsters", hint: "", items: [{ id: "e", text: "Goblin Warrior ×4, Bandit Captain", done: false }] },
    { key: "rewards", title: "Rewards", hint: "", items: [{ id: "f", text: "@[Lantern of Low Tide](" + id(40) + ")", done: false }] },
  ],
};

export { id };

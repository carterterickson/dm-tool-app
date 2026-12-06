// Sample encounters for the /dev previews (no database). Goblin Warrior is real SRD 5.2.1 data.
import { monsterInfo, partyProfile, type FoeGroup, type MonsterInfo } from "@/features/encounters/encounter";
import type { EncounterRow } from "@/features/encounters/data";
import { id, ruleEntries, story } from "./sample";

const GOBLIN = id(900);
const DRAGON = id(901);

export const monsters: Record<string, MonsterInfo> = Object.fromEntries(
  Object.values(ruleEntries).map((r) => [r.id, monsterInfo(r.id, r.name, r.data)]),
);

const millGroups: FoeGroup[] = [
  { count: 4, name: "Goblin Warrior", libId: GOBLIN, cr: 0.25, hp: null, ac: null, round: 1, tactics: "Two shoot from the loft, two rush the door" },
  { count: 1, name: "Mill Wraith", libId: null, cr: 1, hp: 27, ac: 13, round: 3, tactics: "Rises from the millrace when the wheel turns" },
];

export const encounters: EncounterRow[] = [
  { id: id(950), name: "Ambush at the mill", status: "ready", summary: "Goblins guard the ledger in the burned mill", fields: {}, groups: millGroups },
  { id: id(951), name: "The dragon over Duskport", status: "planned", summary: "", fields: {}, groups: [{ count: 1, name: "Adult Red Dragon", libId: DRAGON, cr: 17, hp: null, ac: null, round: 1, tactics: "" }] },
  { id: id(952), name: "Dock brawl", status: "planned", summary: "", fields: {}, groups: [] },
];

export const party = partyProfile(story.filter((r) => r.type === "pc"));

// Sample data for the M2 preview pages (no database). Builds on the M1 sample world.
import type { CardSource, Schedule } from "@/features/memory/trainer";
import type { StoryRow } from "@/features/sessions/prep";
import { C, id, index as m1Index, sampleCombat, story as m1Story } from "../m1/sample";

export { C, id, S, W, worlds } from "../m1/sample";

const t = (min: number) => new Date(Date.UTC(2026, 10, 28, 19, min)).toISOString();
const ev = (n: number, kind: string, text: string, entity_id: string | null = null) => ({ id: `ev${n}`, kind, text, entity_id, created_at: t(n * 7), session_id: "s5" });

export const index = [
  ...m1Index,
  { id: id(90), name: "Old Pell", type: "npc", summary: "Ferryman who saw the fire", aliases: [], tags: ["improvised", "improvised-s5"], status: "alive", campaign_id: null },
  { id: id(91), name: "Gull's Rest", type: "location", summary: "Shack on the far side of the marsh", aliases: [], tags: ["improvised", "improvised-s5"], status: "", campaign_id: null },
  { id: id(100), name: "The Tide Guild burns Brann's inn in reprisal", type: "consequence", summary: "", aliases: [], tags: ["fire"], status: "pending", campaign_id: C },
];

export const events = [
  ev(1, "note", `Party docks at @[Duskport](${id(20)}); fire bells ring`),
  ev(2, "moment", `@[Rook](${id(50)}) carried @[Brann Kettle](${id(11)}) out of the burning Eel`),
  ev(3, "improvised", `Improvised NPC @[Old Pell](${id(90)})`, id(90)),
  ev(4, "note", `@[Ysolde Varn](${id(10)}) offers 50 gp to find the arsonist`),
  ev(5, "combat", "Fight at the mill: 3 Goblin Warriors"),
  ev(6, "clue", "Clue found", id(80)),
  ev(7, "reveal", "Revealed to the party", id(71)),
  ev(8, "thread", "Thread now hot", id(60)),
  ev(9, "roll", "Insight 2d20kh1+3 = 19"),
  ev(10, "note", `Consequence: @[The Tide Guild burns Brann's inn in reprisal](${id(100)})`, id(100)),
  ev(11, "moment", "Mira's patron whispers: “The lantern, child.”"),
];

export const combatants = sampleCombat().combatants.map((c) => ({ name: c.name, side: c.side, entityId: c.entityId }));
export const goblinFight = { id: "f1", name: "Mill ambush", state: sampleCombat(), created_at: t(35) };

export const story: StoryRow[] = [
  ...m1Story,
  { id: id(100), name: "The Tide Guild burns Brann's inn in reprisal", type: "consequence", status: "pending", summary: "", fields: { trigger: "next session", cause_session: "4" } },
  { id: id(101), name: "The mill owner sues the party", type: "consequence", status: "pending", summary: "", fields: { trigger: "party reaches a place", trigger_place: id(22) } },
  { id: id(102), name: "Mira's patron collects on the bargain", type: "consequence", status: "pending", summary: "", fields: { trigger: "in-world date", trigger_when: "Midwinter" } },
];

export const recap = `**Where we were.** The party began in @[Duskport](${id(20)}) as fire bells rang over the harbor.

**What happened.** They met @[Ysolde Varn](${id(10)}) and @[Old Pell](${id(90)}). Rook carried @[Brann Kettle](${id(11)}) out of the burning Eel. They fought three goblins in the mill ashes and learned that Captain Marrow is alive and hiding in the marsh.

**Where we are now.** They are now in @[Saltmarsh Mill](${id(22)}) on 4th of Frostfall. Still open: Who burned the mill?`;

export const sessions = [
  { id: "s5", number: 5, title: "Smoke over the mill", status: "played", play_date: "2026-11-28", in_world_date: "4th of Frostfall", recap, debrief: {}, debriefed_at: null, recap_shared_at: null, location_id: id(22) },
  { id: "s4", number: 4, title: "Fog on the water", status: "played", play_date: "2026-11-21", in_world_date: "2nd of Frostfall", recap: `**Where we were.** The party sailed into @[Duskport](${id(20)}).\n\n**What happened.** They met @[Ysolde Varn](${id(10)}). Mira's patron spoke through the harbor bell.\n\n**Where we are now.** They rest at @[The Drowned Eel](${id(21)}).`, debrief: {}, debriefed_at: "2026-11-21T23:00:00Z", recap_shared_at: "2026-11-22T10:00:00Z", location_id: id(20) },
];

export const appearances = [
  { entity_id: id(10), session_id: "s5", role: "met", note: "Offered 50 gp to find the arsonist" },
  { entity_id: id(11), session_id: "s5", role: "met", note: "Rescued from the fire" },
  { entity_id: id(22), session_id: "s5", role: "visited", note: "" },
  { entity_id: id(10), session_id: "s4", role: "met", note: "First meeting at the harbor" },
  { entity_id: id(21), session_id: "s4", role: "visited", note: "" },
];

/** A stand-in portrait for the face-and-name drill: a grey silhouette, no network needed. */
const PORTRAIT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#5b6b73"/><circle cx="50" cy="38" r="18" fill="#c9d1d4"/><path d="M18 100c4-24 18-34 32-34s28 10 32 34z" fill="#c9d1d4"/></svg>')}`;

export const cardSources: CardSource[] = [
  { id: id(10), name: "Ysolde Varn", type: "npc", status: "alive", summary: "Harbormaster of Duskport. Owes the Tide Guild.", fields: { role: "Harbormaster", want: "Keep the guild's ledger buried", voice: "Clipped, never blinks", secret: "She set the fire herself" }, portrait: PORTRAIT },
  { id: id(11), name: "Brann Kettle", type: "npc", status: "alive", summary: "Innkeeper of the Drowned Eel", fields: { want: "Rebuild the Eel", voice: "Booming laugh, calls everyone 'lamb'" } },
  { id: id(30), name: "The Tide Guild", type: "faction", status: "active", summary: "Dockworkers' guild turned protection racket", fields: { goal: "Own every pier in Duskport", method: "Fires and favors" } },
  ...m1Story.map((s) => ({ ...s, fields: { ...s.fields, ...(s.id === id(60) ? { stakes: "The guild takes the docks" } : {}) } })),
];

export const schedules: Schedule[] = [
  { entity_id: id(10), card_key: "who", ease: 2.6, interval_days: 3, reps: 2, lapses: 0, due_at: "2026-11-30T00:00:00Z", last_rating: "knew" },
];

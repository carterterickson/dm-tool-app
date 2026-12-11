// Sample data for the M3 preview pages (no database). Builds on the M1 sample campaign.
import type { StoryRow } from "@/features/sessions/prep";
import { id, story as m1 } from "../m1/sample";

export { C, index, W, worlds } from "../m1/sample";

const r = (n: number, name: string, type: string, status: string, fields: Record<string, string> = {}, summary = ""): StoryRow => ({ id: id(n), name, type, status, summary, fields });

export const rows: StoryRow[] = [
  ...m1.map((s) =>
    s.id === id(51)
      ? { ...s, fields: { ...s.fields, goals: "Break the pact without losing her sister", fears: "Becoming her patron's tool", ties: "Sister Ilse in Duskport", hooks: "[in play] Her patron wants the Lantern\n[planted] A letter from Ilse, unsigned\nThe drowned town sings to her in dreams", arc_question: "Will Mira choose her sister over power?", arc_type: "connecting", obstacle: "Her patron, the thing beneath @[Duskport](" + id(20) + "), wants the Lantern lit. It speaks through the harbor bells at low tide and has promised Ilse a cure if Mira opens the Drowned Stair before the Midsummer vote.", struggle: "A broken bond with Ilse she still cares about", arc_stage: "rising action", payoff: "Ilse offers to take the pact instead", enjoys: "talking, big choices" } }
      : s.id === id(52)
        ? { ...s, fields: { ...s.fields, arc_type: "seeking", obstacle: "The Tide Guild has the map to Marrow's wreck", enjoys: "loot, puzzles", include: "Hand her the lock puzzles; ask what she pockets.", hooks: "Old crew owes her a share\n[paid off] Stole the guild seal" } }
        : s,
  ),
  r(15, "Harbormaster Quell", "npc", "", { agenda: "yes", want: "Sell the harbor to the Tide Guild", next_moves: "Quietly raises the berth fees\nSails out to @[Saltmarsh Mill](" + id(22) + ") to meet the buyer\nSigns the deed", whereabouts: id(20), mood: "scheming" }),
  r(20, "Duskport", "location", ""),
  r(22, "Saltmarsh Mill", "location", "ruined"),
  r(30, "The Tide Guild", "faction", "active", { archetype: "labor", role: "antagonist", goal: "Own every berth in Duskport", goal_mid: "Win the harbor vote at Midsummer", goal_short_1: "Buy out Harbormaster Quell", goal_short_2: "Scare the fishers into selling", area: "The Duskport docks", expand: "Saltmarsh Mill", ideology: "Order and profit: a harbor run like a ledger keeps everyone fed.", power: "3", wealth: "4", cunning: "3", reach: "2", attitude: "wary", goal_clock: id(300), rivals: "@[Marsh Smugglers](" + id(31) + ")" }),
  r(31, "Marsh Smugglers", "faction", "active", { archetype: "crime", role: "in between", goal: "Find Captain Marrow", goal_short_1: "Steal the guild's wreck charts", power: "2", wealth: "2", cunning: "4", reach: "3", attitude: "wary" }),
  r(460, "Renown with The Tide Guild", "renown", "", { toward: id(30), score: "-3", perks: "-6 | Guild thugs attack on sight\n-3 | Double berth fees\n5 | Free passage on guild ships", log: "-2: Freed the guild's prisoners (now -3, distrusted)" }),
  r(461, "Renown with Duskport", "renown", "", { toward: id(20), score: "4", perks: "2 | Locals point the way\n5 | The harbor watch looks the other way" }),
  r(470, "The party sank the guild's smuggling skiff", "consequence", "due", { affects: id(30), renown: "-1", caused_by: "" }),
  r(471, "Duskport hears the party saved the ferry", "consequence", "pending", { affects: id(20), renown: "+1" }),
  r(100, "The Tide Guild's grip", "arc", "active", { question: "Can the party break the guild before the vote?", villain: id(30), current_beat: id(111), order: "1" }),
  r(101, "The Drowned King", "arc", "planned", { question: "What sleeps under the bay?", villain: id(200), order: "2" }),
  r(110, "The mill fire", "beat", "done", { arc: id(100), order: "1", trigger: "Session 1 strong start" }),
  r(111, "Ysolde's offer", "beat", "in play", { arc: id(100), order: "2", trigger: "When they report the fire" }),
  r(112, "Raid on the guild hall", "beat", "planned", { arc: id(100), order: "3" }),
  r(113, "Bargain with the smugglers", "beat", "planned", { arc: id(100), order: "4", after: id(111) }),
  r(114, "The harbor vote", "beat", "planned", { arc: id(100), order: "5", trigger: "Midsummer" }),
  r(120, "Lights under the water", "beat", "planned", { arc: id(101), order: "1" }),
  r(121, "The Lantern wakes", "beat", "skipped", { arc: id(101), order: "2" }),
  r(130, "Mira faces Ilse at the shrine", "moment", "set up", { pc: id(51), scene: "Shrine of the Tides" }),
  r(131, "Mira and her patron", "pc_arc", "active", { pc: id(51), arc_question: "Will Mira break with her patron before the bill comes due?", arc_type: "controlling", arc_stage: "rising action", obstacle: "Her patron, who holds her true name", struggle: "She likes the power too much", hook: "The patron sends a gift" }),
  r(140, "Who set the mill fire?", "conclusion", "open", { beat: id(112) }),
  r(141, "Captain Marrow is alive", "conclusion", "open"),
  r(142, "Where the Lantern came from", "conclusion", "reached"),
  r(150, "Lamp-oil boots", "clue", "unfound", { conclusion: id(140), where: "Ysolde's office" }),
  r(151, "Scorched ledger page", "clue", "found", { conclusion: id(140) }),
  r(152, "Burned guild seal", "clue", "unfound", { conclusion: id(140), where: "Mill ashes" }),
  r(153, "Fresh tar on the marsh dock", "clue", "unfound", { conclusion: id(141) }),
  r(154, "Marrow's parrot", "clue", "lost", { conclusion: id(141) }),
  r(160, "The bay smells of iron", "foreshadow", "planted", { planted_in: "1", sets_up: id(101) }),
  r(161, "Fish wash up with no eyes", "foreshadow", "reinforced", { planted_in: "2", reinforced_in: "4", sets_up: id(200) }),
  r(162, "Brann hums a sea shanty no one knows", "foreshadow", "paid off", { planted_in: "1" }),
  r(170, "The mill feud", "situation", "active", { actors: "Tide Guild: own the mill land / bribes and fire / thugs, lawyers\nMiller Hask: rebuild / petitions / his savings\nMarsh Smugglers: use the mill dock / quiet deals / boats", moves: "The guild buys the land from Hask's creditors\nHask goes missing", nothing: "The guild owns the marsh dock by midsummer.", clock: id(301) }),
  r(200, "The Drowned King", "front", "active", { danger: "planar force", impulse: "To rise and drown the coast", portents: "Fish die along the shore\nFog never lifts from the bay\nThe drowned town's bells ring\nThe tide does not go out", portents_done: "1", doom: "The bay swallows Duskport.", clock: id(302) }),
  r(300, "Guild buys the berths", "clock", "running", { segments: "8", filled: "5", owner: id(30), trigger: "The guild controls the harbor vote." }),
  r(301, "Mill land sale", "clock", "running", { segments: "4", filled: "2", owner: id(170) }),
  r(302, "The King stirs", "clock", "running", { segments: "6", filled: "6", owner: id(200), trigger: "The drowned bells ring at midnight." }),
  r(303, "Smuggler hunt", "clock", "paused", { segments: "6", filled: "0", owner: id(31) }),
  r(400, "Guild thugs beat a dockhand", "event", "rumored", { turn: "1", when: "1st of Highsun" }),
  r(401, "Smugglers spotted near the mill", "event", "happened", { turn: "2", when: "12th of Highsun" }),
  r(402, "The guild bribed a councilor", "event", "secret", { turn: "2" }),
  r(500, "The harbormaster drinks with smugglers", "rumor", "unheard", { truth: "false", where: id(20) }),
  r(501, "A ghost ship anchors at new moon", "rumor", "unheard", { truth: "partly" }),
  r(600, "The door that answers back", "puzzle", "ready", { kind: "riddle", setup: "A stone door carved with an open mouth. Words spoken to it come back slightly changed.", solution: "Say “Echo”.", hint1: "The door only changes words that aren't its own.", hint2: "Every reply has the same word hidden at the end.", hint3: "Ask it what it is called.", fail_forward: "It opens after an hour, but the noise wakes the crypt." }),
];

/** Table moments logged against PCs in sessions 1–4. */
export const spotlightEvents = [
  ...[1, 1, 2, 3, 3, 4, 4].map((s) => ({ entity_id: id(50), session: s, kind: "moment" })),
  ...[1, 2, 2, 3, 4, 4].map((s) => ({ entity_id: id(51), session: s, kind: "moment" })),
  ...[1, 2].map((s) => ({ entity_id: id(52), session: s, kind: "moment" })),
];
export const links = { [id(51)]: [{ id: id(10), name: "Ysolde Varn", type: "npc" }, { id: id(40), name: "Lantern of Low Tide", type: "item" }] };

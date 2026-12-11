import { describe, expect, it } from "vitest";
import { PLAYER_OWNED, draftableFields } from "@/features/create/plan";
import { HANDOUTS_MAX } from "@/features/blocks/catalog";
import { HANDOUT_DRAFT_MAX } from "@/features/sessions/prep";
import type { PrepBlock } from "@/features/blocks/catalog";
import type { StoryRow } from "@/features/sessions/prep";
import { readPrep } from "@/features/sessions/prep";
import { startPrompt } from "@/features/sessions/start-prompt";
import { handoutBlank, handoutFor, handoutLabel, readHandouts, writeHandouts, joinRewards, readDetail, readHandout, readStart, writeHandout, readTurn, recommendBlocks, rewardSlots, startTests, sessionShape, sessionsWaited, stepsFor, suggestSpotlight, trackedFrom, turnEvents, waitedText } from "@/features/sessions/plan";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const block = (n: number, name: string, job: string, extra: Record<string, string> = {}): PrepBlock => ({ id: id(n), name, summary: "", type: "talk", variant: "", job, source: "world", fields: { job, ...extra } });
const row = (n: number, name: string, type: string, status: string, fields: Record<string, string> = {}) => ({ id: id(n), name, type, status, summary: "", fields }) as unknown as StoryRow;

describe("session shape", () => {
  it("3 hours: recap and a break off the top, 4 slots from hook to showdown", () => {
    expect(sessionShape(3)).toEqual({ play: 155, recap: 10, pause: 15, jobs: ["hook", "obstacle", "reveal", "showdown"] });
  });
  it("short and long nights stay between 2 and 7 blocks", () => {
    expect(sessionShape(2).jobs).toEqual(["hook", "obstacle", "showdown"]);
    expect(sessionShape(6).jobs).toHaveLength(7);
  });
});

describe("recommended blocks", () => {
  const blocks = [block(1, "Bargain with Ysolde", "obstacle"), block(2, "Mira's patron calls", "reveal", { secret: `@[Mira](${id(51)})` }), block(3, "Who burned the mill: the ledger", "hook")];
  const ctx = { threads: ["Who burned the mill?"], pcs: [{ id: id(51), name: "Mira" }], situations: [], spotlight: [id(51)] };
  it("ranks the slot's job, spotlight PCs and threads, with reasons", () => {
    const r = recommendBlocks(blocks, new Set(), "reveal", ctx);
    expect(r[0].block.name).toBe("Mira's patron calls");
    expect(r[0].why).toEqual(["Fits the Reveal slot", "Spotlight: Mira"]);
    expect(r.find((x) => x.block.id === id(3))!.why).toContain("Thread: Who burned the mill?");
  });
  it("leaves out blocks already tonight", () => {
    expect(recommendBlocks(blocks, new Set([id(2)]), "reveal", ctx).map((x) => x.block.id)).not.toContain(id(2));
  });
});

describe("spotlight", () => {
  it("counts sessions since the last moment", () => {
    expect(sessionsWaited([1, 0, 0])).toBe(2);
    expect(sessionsWaited([0, 0, 1])).toBe(0);
    expect(sessionsWaited([0, 0])).toBeNull();
    expect(waitedText(0)).toBe("last session");
    expect(waitedText(2)).toBe("3 sessions ago");
  });
  it("suggests who waited longest", () => {
    const pc = (n: number, waited: number | null) => ({ id: id(n), name: `P${n}`, goals: {}, waited, needsMoment: false });
    expect(suggestSpotlight([pc(1, 0), pc(2, null), pc(3, 2)])).toEqual([id(2), id(3)]);
  });
  it("stores picks with a known kind, once per PC", () => {
    const p = readPrep({ sections: [], spotlight: [{ pc: id(1), kind: "lore", text: "x" }, { pc: id(1), kind: "lore" }, { pc: "bad" }, { pc: id(2), kind: "nope", block: id(9) }] });
    expect(p.spotlight).toEqual([{ pc: id(1), kind: "lore", text: "x" }, { pc: id(2), kind: "obstacle", text: "", block: id(9) }]);
  });
});

describe("world turn list", () => {
  const rows = [
    row(30, "The Tide Guild", "faction", "active", { goal_clock: id(300) }),
    row(300, "Guild buys the berths", "clock", "running", { segments: "8", filled: "7", owner: id(30) }),
    row(302, "The King stirs", "clock", "running", { segments: "6", filled: "6" }),
    row(303, "Smuggler hunt", "clock", "paused", { segments: "6", filled: "0" }),
    row(200, "The Drowned King", "front", "active", { portents: "Fish die\nFog stays", portents_done: "1" }),
    row(201, "The Sleeping Tide", "front", "dormant", { portents: "Bells ring", portents_done: "0" }),
    row(15, "Quell", "npc", "", { agenda: "yes", next_moves: `Sails to @[Gull Rock](${id(40)})\nSigns the deed` }),
    row(16, "Dead Pell", "npc", "dead", { agenda: "yes", next_moves: "Haunts the pier" }),
    row(40, "Gull Rock", "location", "", {}),
  ];
  const tracked = trackedFrom(rows);
  it("lists faction goal clocks, fronts and agenda NPCs; full and paused clocks drop out", () => {
    expect(tracked.map((t) => `${t.kind}:${t.name}:${t.label}`)).toEqual(["clock:The Tide Guild:Guild buys the berths", "front:The Drowned King (threat):Warning sign: Fog stays", "npc:Quell:Agenda: Sails to Gull Rock"]);
    expect(stepsFor(tracked[0])).toEqual([0, 1]);
  });
  it("turns moves and news into world-turn events", () => {
    const plan = readTurn({ moves: { [id(300)]: 1, [id(200)]: 1, [id(15)]: 0 }, news: [{ text: "The chain is sold", source: id(30) }, { text: " " }] })!;
    const ev = turnEvents(tracked, plan);
    expect(ev.map((e) => e.text)).toEqual(["The Tide Guild: Guild buys the berths moves to 8/8", "Warning sign: Fog stays", "The chain is sold"]);
    expect(ev[0].effects).toEqual([{ kind: "tick", clock: id(300), by: 1 }]);
    expect(ev[1].effects).toEqual([{ kind: "portent", front: id(200) }]);
    expect(ev[2].source).toBe(id(30));
    // An NPC's move is used up, and it goes where the move took it.
    const npc = turnEvents(tracked, { moves: { [id(15)]: 1 }, news: [] });
    expect(npc[0].effects).toEqual([{ kind: "field", entity: id(15), values: { next_moves: "Signs the deed", whereabouts: id(40) } }]);
  });
});

describe("strong start", () => {
  const ctx = { spotlight: ["Rook Ashby"], pcs: ["Rook Ashby", "Tamsin Vale"], threads: ["The missing ledger"] };
  it("checks the 4 tests from the five answers", () => {
    expect(startTests({}, ctx).map((t) => t.ok)).toEqual([false, false, false, false]);
    const t = startTests({ happening: "The inn is burning as they dock", tie: "Rook's sister is upstairs", choice: "Shutter, stair, or chase" }, ctx);
    expect(t.map((x) => x.ok)).toEqual([true, true, true, true]);
    // No spotlight picked: any PC counts.
    expect(startTests({ happening: "Tamsin's old crew is here, armed" }, { ...ctx, spotlight: [] }).find((x) => x.key === "spotlight")).toMatchObject({ ok: true, label: "Hooks a PC" });
  });
  it("keeps only a well-formed saved start", () => {
    expect(readStart(null)).toBeUndefined();
    expect(readStart({ title: "", where: 3 })).toBeUndefined();
    expect(readStart({ title: "Bells", happening: "x".repeat(900) })?.happening).toHaveLength(600);
  });
  it("asks the AI for three pitches tied to the campaign", () => {
    const { system, prompt } = startPrompt({ block: { name: "Fire at the Drowned Eel", summary: "", kind: "fight" }, lastTime: ["They lost the ledger"], threads: ["The missing ledger"], spotlight: [{ name: "Rook", goal: "Find his sister", moment: "" }], world: [], previous: ["Bells"], related: "" });
    expect(system).toContain("forces a choice");
    expect(prompt).toContain("<first_block>");
    expect(prompt).toContain("Rook: goal Find his sister");
    expect(prompt).toContain("<already_offered>");
  });
});

describe("develop parts", () => {
  it("splits rewards into slots and back", () => {
    const s = rewardSlots("On defeated foes: 3 gp each\nHidden: Signet ring (Investigation DC 15)\nOn defeated foes: a lamp lens\nA favor from Mara");
    expect(s["On defeated foes"]).toEqual(["3 gp each", "a lamp lens"]);
    expect(s.Other).toEqual(["A favor from Mara"]);
    expect(joinRewards(s)).toBe("On defeated foes: 3 gp each\nOn defeated foes: a lamp lens\nHidden: Signet ring (Investigation DC 15)\nA favor from Mara");
  });
  it("reads a Look closer detail", () => {
    expect(readDetail("Perception DC 13: salt on the glass")).toEqual({ check: "Perception", dc: 13, text: "salt on the glass" });
    expect(readDetail("just a note")).toBeNull();
  });
});

describe("handouts and puzzles", () => {
  it("writes and reads a typed puzzle, and keeps older free text", () => {
    const h = { ...handoutFor("sequence"), text: "Nine bells hang in the cellar.", solution: "Ring them in hymn order" };
    const text = writeHandout(h);
    expect(text.split("\n")[0]).toBe("Puzzle · Sequence");
    expect(text).toContain("Hint 1: ");
    expect(readHandout(text)).toEqual(h);
    expect(readHandout("A note from Pell")).toMatchObject({ type: "", text: "A note from Pell" });
    expect(handoutFor("letter").time).toBe("");
  });

  it("keeps handout text that looks like a labelled line", () => {
    const h = { ...handoutFor("letter"), text: "From: Captain Mira\nMeet at the docks.", from: "Mira, to her brother" };
    expect(readHandout(writeHandout(h))).toEqual(h);
  });

  it("holds several handouts on one block, and reads an older single one as the first (card #451)", () => {
    const a = { ...handoutFor("sequence"), text: "Nine bells hang in the cellar.", solution: "Hymn order" };
    const b = { ...handoutFor("letter"), text: "Meet at the docks.", from: "Mira" };
    const c = { ...handoutFor(""), text: "A scrap of sailcloth with a tide table." };
    const text = writeHandouts([a, b, c]);
    expect(text.match(/═══ Next handout ═══/g)).toHaveLength(2);
    expect(readHandouts(text)).toEqual([a, b, c]);
    expect(readHandouts(writeHandout(a))).toEqual([a]);
    expect(readHandouts("A note from Pell")).toMatchObject([{ type: "", text: "A note from Pell" }]);
    expect(readHandouts("")).toEqual([]);
    expect(writeHandouts([a, handoutFor("")])).toBe(writeHandout(a));
  });

  it("lets a block's Handout field hold several full handouts, past a plain field's 4000 (Codex on #520)", () => {
    const long = (type: string) => ({ ...handoutFor(type), text: "x".repeat(3500) });
    const three = writeHandouts([long("letter"), long("journal"), long("notice")]);
    expect(three.length).toBeGreaterThan(4000);
    expect(three.length).toBeLessThanOrEqual(HANDOUTS_MAX);
    // A draft is never cut shorter than what the block can hold.
    expect(HANDOUT_DRAFT_MAX).toBe(HANDOUTS_MAX);
  });

  it("starts every type empty, with only its presets, and names saved ones", () => {
    expect(handoutFor("letter")).toMatchObject({ text: "", from: "", reveal: "" });
    expect(handoutBlank(handoutFor("sequence"))).toBe(true);
    expect(handoutBlank({ ...handoutFor("sequence"), solution: "x" })).toBe(false);
    expect(handoutBlank(handoutFor(""))).toBe(true);
    expect(handoutLabel({ ...handoutFor("letter"), text: "Meet at the docks.\nCome alone." })).toEqual({ kind: "Handout · Letter", text: "Meet at the docks." });
  });
});

describe("AI drafting on a new player character (usage test pick, Dec 10)", () => {
  it("never drafts what belongs to the player", () => {
    const keys = draftableFields("pc").map((f) => f.key);
    for (const k of PLAYER_OWNED) expect(keys, k).not.toContain(k);
    expect(keys).toContain("hook");
  });
  it("still drafts every text field on an NPC", () => {
    expect(draftableFields("npc").length).toBeGreaterThan(3);
  });
});

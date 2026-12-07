import { describe, expect, it } from "vitest";
import type { PrepBlock } from "@/features/blocks/catalog";
import type { StoryRow } from "@/features/sessions/prep";
import { readPrep } from "@/features/sessions/prep";
import { readTurn, recommendBlocks, sessionShape, sessionsWaited, stepsFor, suggestSpotlight, trackedFrom, turnEvents, waitedText } from "@/features/sessions/plan";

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
    row(15, "Quell", "npc", "", { agenda: "yes", next_moves: "Raises the berth fees\nSigns the deed" }),
  ];
  const tracked = trackedFrom(rows);
  it("lists faction goal clocks, fronts and agenda NPCs; full and paused clocks drop out", () => {
    expect(tracked.map((t) => `${t.kind}:${t.name}:${t.label}`)).toEqual(["clock:The Tide Guild:Guild buys the berths", "front:The Drowned King (front):Portent: Fog stays", "npc:Quell:Agenda: Raises the berth fees"]);
    expect(stepsFor(tracked[0])).toEqual([0, 1]);
  });
  it("turns moves and news into world-turn events", () => {
    const plan = readTurn({ moves: { [id(300)]: 1, [id(200)]: 1, [id(15)]: 0 }, news: [{ text: "The chain is sold", source: id(30) }, { text: " " }] })!;
    const ev = turnEvents(tracked, plan);
    expect(ev.map((e) => e.text)).toEqual(["The Tide Guild: Guild buys the berths moves to 8/8", "Portent: Fog stays", "The chain is sold"]);
    expect(ev[0].effects).toEqual([{ kind: "tick", clock: id(300), by: 1 }]);
    expect(ev[1].effects).toEqual([{ kind: "portent", front: id(200) }]);
    expect(ev[2].source).toBe(id(30));
  });
});

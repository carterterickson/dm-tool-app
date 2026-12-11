import { describe, expect, it } from "vitest";
import type { StoryRow } from "@/features/sessions/prep";
import {
  applyTicks,
  clueMap,
  newsSheet,
  reorder,
  clockSlices,
  conclusionCheck,
  foreshadowLedger,
  formatHooks,
  frontView,
  moveMarker,
  nextHook,
  parseHooks,
  proposeWorldTurn,
  npcMoves,
  reinforce,
  rng,
  rollRumor,
  rumorTable,
  spotlight,
  storylineLanes,
  tickClock,
} from "@/features/story/living";
import { STARTER_PUZZLES } from "@/features/story/puzzles";
import { TYPES, typeDef } from "@/features/lore/registry";

const row = (id: string, type: string, status = "", fields: Record<string, string> = {}): StoryRow => ({ id, name: id, type, status, summary: "", fields });

describe("registry", () => {
  it("registers every M3 type once, campaign-scoped except puzzles", () => {
    const keys = TYPES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of ["arc", "beat", "moment", "conclusion", "foreshadow", "situation", "front", "clock", "event", "rumor"])
      expect(typeDef(k).scope).toBe("campaign");
    expect(typeDef("puzzle").scope).toBe("world");
    expect(typeDef("clue").statuses).toContain("lost");
  });
});

describe("storyline", () => {
  const rows = [
    row("arc1", "arc", "active", { current_beat: "b2", order: "1" }),
    row("b1", "beat", "done", { arc: "arc1", order: "1" }),
    row("b2", "beat", "in play", { arc: "arc1", order: "2" }),
    row("b3", "beat", "planned", { arc: "arc1", order: "3", after: "b1" }),
    row("b4", "beat", "skipped", { arc: "arc1", order: "4" }),
    row("loose", "beat", "planned"),
  ];
  it("orders beats per arc, marks the party, counts progress without skipped", () => {
    const lanes = storylineLanes(rows);
    expect(lanes.map((l) => l.name)).toEqual(["arc1", "Unsorted beats"]);
    expect(lanes[0].beats.map((b) => b.id)).toEqual(["b1", "b2", "b3", "b4"]);
    expect(lanes[0].beats.find((b) => b.here)?.id).toBe("b2");
    expect(lanes[0].beats[2].branchOf).toBe("b1");
    expect(lanes[0].progress).toEqual({ done: 1, total: 3 });
  });
  it("moving the marker finishes the old beat", () => {
    expect(moveMarker(storylineLanes(rows)[0], "b3")).toEqual([
      { beat: "b2", status: "done" },
      { beat: "b3", status: "in play" },
    ]);
  });
});

describe("hooks", () => {
  it("parses status prefixes and round-trips", () => {
    const text = "Her brother is alive\n[planted] The patron's mark\n[paid off] Old debt";
    const hooks = parseHooks(text);
    expect(hooks.map((h) => h.status)).toEqual(["unused", "planted", "paid off"]);
    expect(formatHooks(hooks)).toBe(text);
    expect(nextHook(row("pc", "pc", "active", { hooks: text }))?.text).toBe("The patron's mark");
  });
});

describe("spotlight", () => {
  it("flags a PC under the table average two sessions running", () => {
    const pcs = [row("a", "pc", "active"), row("b", "pc", "active"), row("c", "pc", "retired")];
    const ev = (pc: string, session: number) => ({ entity_id: pc, session, kind: "moment" });
    const events = [ev("a", 3), ev("a", 3), ev("b", 3), ev("a", 4), ev("a", 5), ev("a", 5)];
    const rows = spotlight(pcs, events, [1, 2, 3, 4, 5]);
    expect(rows.map((r) => r.pc.id)).toEqual(["a", "b"]);
    expect(rows[0].perSession).toEqual([0, 2, 1, 2]);
    expect(rows[1].needsMoment).toBe(true);
    expect(rows[0].needsMoment).toBe(false);
  });
});

describe("three-clue checker", () => {
  it("counts found + unfound and ignores lost clues", () => {
    const rows = [
      row("c1", "conclusion", "open"),
      row("c2", "conclusion", "reached"),
      row("k1", "clue", "found", { conclusion: "c1" }),
      row("k2", "clue", "unfound", { conclusion: "c1" }),
      row("k3", "clue", "lost", { conclusion: "c1" }),
    ];
    const [a, b] = conclusionCheck(rows);
    expect([a.found, a.open, a.reachable, a.warn]).toEqual([1, 1, 2, true]);
    expect(b.warn).toBe(false);
  });
});

describe("foreshadowing", () => {
  it("is stale after N sessions since last mention; reinforce dedupes", () => {
    const rows = [row("f1", "foreshadow", "planted", { planted_in: "1", reinforced_in: "3" }), row("f2", "foreshadow", "paid off", { planted_in: "1" })];
    const [f1, f2] = foreshadowLedger(rows, 7, 4);
    expect([f1.lastSeen, f1.age, f1.mentions, f1.stale]).toEqual([3, 6, 2, true]);
    expect(f2.stale).toBe(false);
    expect(reinforce("3, 5", 5)).toBe("3, 5");
    expect(reinforce("", 4)).toBe("4");
  });
});

describe("clocks", () => {
  it("ticks, clamps, and fires once when full", () => {
    const c = row("k", "clock", "running", { segments: "4", filled: "3", trigger: "The ritual completes", then: "k2" });
    expect(tickClock(c, 1)).toEqual({ id: "k", filled: 4, status: "full", fired: { trigger: "The ritual completes", start: "k2" } });
    expect(tickClock({ ...c, status: "full", fields: { ...c.fields, filled: "4" } }, 1).fired).toBeNull();
    expect(tickClock(c, -5).filled).toBe(0);
    expect(clockSlices(6)).toHaveLength(6);
  });
  it("starts the linked clock when one fills", () => {
    const a = row("a", "clock", "running", { segments: "4", filled: "3", then: "b" });
    const b = row("b", "clock", "paused", { segments: "6", filled: "0" });
    const r = applyTicks([a, b], [{ kind: "tick", clock: "a", by: 2 }]);
    expect(r.fired).toHaveLength(1);
    expect(r.clocks.find((c) => c.id === "b")?.status).toBe("running");
    expect(r.clocks.find((c) => c.id === "a")?.fields.filled).toBe("4");
  });
});

describe("world turn", () => {
  const goal = row("g", "clock", "running", { segments: "8", filled: "2" });
  const input = {
    factions: [row("Tide Guild", "faction", "active", { goal_clock: "g", reach: "5", power: "3", cunning: "3", wealth: "3", attitude: "hostile", rivals: "@[Smugglers](x)" })],
    fronts: [row("Drowned King", "front", "active", { portents: "Fish die\nFog never lifts\nThe bay rises", portents_done: "1" })],
    clocks: [goal, row("idle", "clock", "running", { segments: "6", filled: "0" })],
    situations: [row("Mill feud", "situation", "active", { moves: "The miller hires thugs\nThe mill burns" })],
  };
  it("is deterministic for a seed and only proposes", () => {
    const a = proposeWorldTurn(input, "month", 42);
    expect(a).toEqual(proposeWorldTurn(input, "month", 42));
    expect(a.filter((p) => p.source === "Tide Guild")).toHaveLength(2);
    expect(a.some((p) => p.text === "Mill feud: The miller hires thugs")).toBe(true);
    expect(a.some((p) => p.key === "clock-idle")).toBe(true);
    expect(proposeWorldTurn(input, "days", 42).some((p) => p.key === "clock-idle")).toBe(false);
  });
  it("names the next short-term goal when a faction makes progress on its clock", () => {
    const withGoal = { ...input, factions: [{ ...input.factions[0], fields: { ...input.factions[0].fields, goal_short_1: "Buy out Quell" } }] };
    const all = Array.from({ length: 40 }, (_, s) => proposeWorldTurn(withGoal, "season", s)).flat();
    expect(all.some((p) => p.text === "Tide Guild makes progress on “g” toward Buy out Quell.")).toBe(true);
  });
  it("front portents propose the next unhappened one", () => {
    expect(frontView(input.fronts[0]).next).toBe("Fog never lifts");
    const many = Array.from({ length: 30 }, (_, s) => proposeWorldTurn(input, "season", s)).flat();
    const p = many.find((p) => p.key === "front-Drowned King");
    expect(p?.text).toBe("Warning sign: Fog never lifts");
    expect(p?.effects[0]).toEqual({ kind: "portent", front: "Drowned King" });
  });
  it("seeded rng stays in [0,1)", () => {
    const r = rng(1);
    for (let i = 0; i < 100; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("rumors", () => {
  it("builds a table from rumors, recent events and secrets about the place", () => {
    const rows = [
      row("r1", "rumor", "unheard", { where: "town", truth: "false" }),
      row("r2", "rumor", "heard", { where: "town" }),
      row("r3", "rumor", "unheard", { where: "elsewhere" }),
      row("e1", "event", "happened", { turn: "3" }),
      row("e0", "event", "happened", { turn: "1" }),
      row("s1", "secret", "hidden", { about: "town" }),
      row("s2", "secret", "revealed", { about: "town" }),
    ];
    const t = rumorTable(rows, "town");
    expect(t.map((o) => o.key)).toEqual(["r1", "event-e1", "secret-s1"]);
    expect(rollRumor(t, () => 0.99)?.key).toBe("secret-s1");
    expect(rollRumor([], () => 0)).toBeNull();
  });
});

describe("starter puzzles", () => {
  it("has 20 complete patterns with unique keys", () => {
    expect(STARTER_PUZZLES).toHaveLength(20);
    expect(new Set(STARTER_PUZZLES.map((p) => p.key)).size).toBe(20);
    for (const p of STARTER_PUZZLES) expect(p.hints.every(Boolean) && p.solution && p.failForward).toBeTruthy();
  });
});

describe("clue map", () => {
  it("draws places on the left, conclusions on the right, one arrow per clue", () => {
    const rows = [
      row("c1", "conclusion", "open"),
      row("loc", "location"),
      row("k1", "clue", "found", { conclusion: "c1", where: "loc" }),
      row("k2", "clue", "unfound", { conclusion: "c1", where: "Mill ashes" }),
      row("k3", "clue", "unfound", { conclusion: "c1" }),
      row("k4", "clue", "unfound", { secret: "s" }),
    ];
    const m = clueMap(rows, { width: 500 });
    expect(m.nodes.filter((n) => n.kind === "place").map((n) => n.label)).toEqual(["loc", "Mill ashes", "Floating"]);
    expect(m.edges).toHaveLength(3);
    expect(m.nodes.find((n) => n.id === "c1")).toMatchObject({ x: 484, warn: false });
    expect(new Set(m.edges.map((e) => e.port)).size).toBe(3);
  });
});

describe("drag reorder", () => {
  it("moves an item before another or to the end", () => {
    expect(reorder(["a", "b", "c"], "c", "a")).toEqual([{ id: "c", order: 1 }, { id: "a", order: 2 }, { id: "b", order: 3 }]);
    expect(reorder(["a", "b", "c"], "a", null).map((x) => x.id)).toEqual(["b", "c", "a"]);
  });
});

describe("news sheet", () => {
  it("keeps secrets and false rumors out, newest turn first", () => {
    const rows = [
      row("Old news", "event", "happened", { turn: "1" }),
      row("Guild raid", "event", "rumored", { turn: "3", when: "Midsummer" }),
      row("Bribe", "event", "secret", { turn: "3" }),
      row("Ships seen", "event", "happened", { turn: "2" }),
      row("Ghost ship", "rumor", "unheard", { truth: "partly" }),
      row("Lie", "rumor", "unheard", { truth: "false" }),
      row("Dup", "rumor", "unheard", { truth: "true", source: "Guild raid" }),
    ];
    expect(newsSheet(rows)).toEqual({ headline: "Guild raid", stories: ["Ships seen"], rumors: ["Ghost ship"], when: "Midsummer", turn: 3 });
  });
});

describe("NPC agendas (F-07.06)", () => {
  const place = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const npc = (fields: Record<string, string>, status = "") => ({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Quell", type: "npc", status, summary: "", fields });
  const seq = (...xs: number[]) => {
    let i = 0;
    return () => xs[i++ % xs.length];
  };
  it("a success does the next move, drops it from the list and moves them to a mentioned place", () => {
    const [p] = npcMoves([npc({ agenda: "yes", next_moves: `Sails to @[The Mill](${place})\nSigns the deed`, mood: "eager" })], new Set([place]), seq(0.5));
    expect(p.text).toBe("Quell: Sails to The Mill");
    expect(p.roll).toContain("d6 4 + 1 (eager)");
    expect(p.effects).toEqual([{ kind: "field", entity: npc({}).id, values: { next_moves: "Signs the deed", whereabouts: place } }]);
    expect(p.rumor).toBe(true);
  });
  it("a low roll stalls and changes nothing; afraid NPCs stall more", () => {
    const [p] = npcMoves([npc({ agenda: "yes", next_moves: "Flee town", mood: "afraid" })], new Set(), seq(0.3));
    expect(p.text).toContain("is held up");
    expect(p.effects).toEqual([]);
  });
  it("skips unflagged, dead, and NPCs with no moves", () => {
    expect(npcMoves([npc({ next_moves: "x" }), npc({ agenda: "yes", next_moves: "x" }, "dead"), npc({ agenda: "yes" })], new Set(), seq(0.9))).toEqual([]);
  });
  it("world turn includes flagged NPCs after everything else, so old seeds replay the same", () => {
    const base = { factions: [], fronts: [], clocks: [], situations: [] };
    const withNpc = proposeWorldTurn({ ...base, npcs: [npc({ agenda: "yes", next_moves: "Buy a boat" })] }, "days", 3);
    expect(withNpc.map((p) => p.key)).toEqual(["npc-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]);
  });
});

describe("three-clue warnings", () => {
  it("lists only open conclusions below three reachable clues", () => {
    const rows = [
      row("weak", "conclusion", "open"),
      row("done", "conclusion", "reached"),
      row("solid", "conclusion", "open"),
      ...["a", "b", "c"].map((k) => row(k, "clue", "unfound", { conclusion: "solid" })),
      row("d", "clue", "found", { conclusion: "weak" }),
    ];
    expect(conclusionCheck(rows).filter((c) => c.warn).map((c) => [c.id, c.reachable])).toEqual([["weak", 1]]);
  });
});

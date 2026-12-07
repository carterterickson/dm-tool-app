import { describe, expect, it } from "vitest";
import {
  dueReveals,
  fittingLinks,
  parseNpcLines,
  parseOutcomes,
  readNudge,
  readRunPlan,
  readTaps,
  revealNudge,
  sceneKit,
  startingBlock,
  swapIn,
  type RunBlock,
} from "@/features/cockpit/run-blocks";
import type { SearchEntry } from "@/features/lore/search";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const block = (n: number, name: string, fields: Record<string, string> = {}): RunBlock => ({ id: id(n), name, summary: "", type: "talk", variant: "bargain", job: "hook", fields });
const entry = (n: number, name: string, type = "npc", extra: Partial<SearchEntry> = {}): SearchEntry => ({ id: id(n), name, type, aliases: [], tags: [], summary: "", status: "", campaign_id: null, ...extra });

describe("readRunPlan", () => {
  it("reads order, spares and reveals and drops junk", () => {
    const plan = readRunPlan({ blocks: { order: [id(1), id(2), "nope", id(1)], spares: [id(2), id(3)], reveals: [{ blockId: id(1), text: "The mayor lied" }, { blockId: "x", text: "bad" }, { blockId: id(2), secretId: id(9), text: "" }] } });
    expect(plan.order).toEqual([id(1), id(2)]);
    expect(plan.spares).toEqual([id(3)]);
    expect(plan.reveals).toEqual([{ blockId: id(1), secretId: undefined, text: "The mayor lied" }, { blockId: id(2), secretId: id(9), text: "" }]);
  });
  it("is empty when prep has no blocks yet", () => {
    expect(readRunPlan({ sections: [] })).toEqual({ order: [], spares: [], reveals: [] });
    expect(readRunPlan(null)).toEqual({ order: [], spares: [], reveals: [] });
  });
});

describe("readTaps", () => {
  it("keeps well-formed taps with an optional note", () => {
    const taps = readTaps({ taps: [{ blockId: id(1), outcome: "They won", at: "2026-12-07T03:00:00Z", note: " Rook nearly died " }, { blockId: id(1), outcome: "", at: "2026-12-07T03:00:00Z" }, { blockId: id(1), outcome: "x", at: "yesterday" }] });
    expect(taps).toEqual([{ blockId: id(1), outcome: "They won", at: "2026-12-07T03:00:00Z", note: "Rook nearly died" }]);
  });
});

describe("parseOutcomes", () => {
  const tonight = [block(1, "Bandits at the shop"), block(2, "Chase through the market"), block(3, "The mayor's secret")];
  it("points each outcome at a named block, else at the next block", () => {
    const out = parseOutcomes("- They win → The mayor's secret\n- A bandit flees, ends in the Chase through the market\nThey lose", id(1), tonight);
    expect(out).toEqual([
      { text: "They win", next: id(3), nextName: "The mayor's secret" },
      { text: "A bandit flees, ends in the Chase through the market", next: id(2), nextName: "Chase through the market" },
      { text: "They lose", next: id(2), nextName: "Chase through the market" },
    ]);
  });
  it("follows a mention of another block and has no next after the last block", () => {
    expect(parseOutcomes(`Win: see @[Bandits at the shop](${id(1)})`, id(3), tonight)[0]).toMatchObject({ next: id(1), text: "Win: see Bandits at the shop" });
    expect(parseOutcomes("Walk away", id(3), tonight)[0]).toEqual({ text: "Walk away", next: null, nextName: undefined });
  });
});

describe("parseNpcLines", () => {
  it("reads mentioned and plain speakers", () => {
    expect(parseNpcLines(`@[Ysolde](${id(5)}): Papers first.\nBrann: Run!\nA cold wind blows.`)).toEqual([
      { who: "Ysolde", whoId: id(5), line: "Papers first." },
      { who: "Brann", line: "Run!" },
      { who: "", line: "A cold wind blows." },
    ]);
  });
});

describe("sceneKit", () => {
  it("keeps only the filled parts", () => {
    expect(sceneKit({ fields: { scene_music: "tavern", scene_sound: " ", scene_picture: "https://x.test/a.jpg" } })).toEqual({ music: "tavern", picture: "https://x.test/a.jpg" });
  });
});

describe("dueReveals", () => {
  const order = [id(1), id(2), id(3)];
  const reveals = [{ blockId: id(1), text: "a" }, { blockId: id(2), text: "b" }, { blockId: id(3), text: "c" }];
  it("shows the current block's reveal first, then overdue ones, never later ones", () => {
    const due = dueReveals(reveals, order, id(2), new Set());
    expect(due.map((r) => [r.text, r.overdue])).toEqual([["b", false], ["a", true]]);
  });
  it("drops reveals marked done", () => {
    expect(dueReveals(reveals, order, id(2), new Set([`${id(1)}:0`])).map((r) => r.text)).toEqual(["b"]);
  });
});

describe("fittingLinks", () => {
  it("puts mentioned entries first, then ones that share words, and skips PCs and blocks", () => {
    const b = block(1, "Smoke over the mill", { cast: `@[Ysolde Varn](${id(10)})`, secret: "The guild ledger burned in the mill fire" });
    const index = [entry(10, "Ysolde Varn"), entry(11, "Rook", "pc", { summary: "mill fire" }), entry(12, "The Guild Ledger", "item", { summary: "burned records" }), entry(13, "Saltmarch Mill", "location", { summary: "old mill fire" }), entry(14, "Weather", "lore"), entry(1, "Smoke over the mill", "block")];
    expect(fittingLinks(b, index).map((e) => e.name)).toEqual(["Ysolde Varn", "The Guild Ledger", "Saltmarch Mill"]);
  });
});

describe("swapIn and startingBlock", () => {
  it("puts a spare right after the block in play", () => {
    expect(swapIn({ order: [id(1), id(2)], spares: [id(3)] }, id(3), id(1))).toEqual({ order: [id(1), id(3), id(2)], spares: [] });
  });
  it("opens on the last tapped block, else the first", () => {
    expect(startingBlock([id(1), id(2)], [])).toBe(id(1));
    expect(startingBlock([id(1), id(2)], [{ blockId: id(2), outcome: "x", at: "2026-12-07T03:00:00Z" }])).toBe(id(2));
    expect(startingBlock([], [])).toBeNull();
  });
});

describe("reveal nudges", () => {
  it("round-trips the wiki marker", () => {
    const n = revealNudge("The drowned bell", id(7));
    expect(readNudge(n)).toEqual({ text: "Just revealed: The drowned bell", entityId: id(7) });
    expect(readNudge("Look at the TV")).toEqual({ text: "Look at the TV" });
  });
});

import { describe, expect, it } from "vitest";
import { buildUpdates, cooldownNotes, emptyAfter, nextUpdate, plainRecap, readAfter, readBlocks, readTaps, stepDone, tapLines, unusedBlocks, openThreads, recapLinked, recapLinks, recapPlain } from "@/features/after/after";
import type { Proposal } from "@/features/memory/debrief";
import type { StoryRow } from "@/features/sessions/prep";

const row = (id: string, name: string, type: string, status = ""): StoryRow => ({ id, name, type, status, summary: "", fields: {} });

describe("after: stored answers", () => {
  it("reads junk as an empty flow and keeps valid answers", () => {
    expect(readAfter(null)).toEqual(emptyAfter());
    const a = readAfter({ step: "recap", cooldown: { stars: { p1: { star: "the fire", wish: "" }, p2: { star: "", wish: "" } }, best: "Rook's carry" }, updates: { x: "accepted", y: "maybe" }, shelf: { "block:b": "next", "block:c": "later" }, extra: [{ key: "thread:t", kind: "thread", name: "Who pays?" }, { key: "bad", kind: "clock", name: "No id" }] });
    expect(a.step).toBe("recap");
    expect(Object.keys(a.cooldown.stars)).toEqual(["p1"]);
    expect(a.updates).toEqual({ x: "accepted" });
    expect(a.shelf).toEqual({ "block:b": "next" });
    expect(a.extra).toHaveLength(1);
  });

  it("turns the cooldown into notes with player names", () => {
    const c = readAfter({ cooldown: { stars: { p1: { star: "the fire", wish: "more ships" } }, surprise: "They spared the goblin" } }).cooldown;
    expect(cooldownNotes(c, [{ id: "p1", name: "Rook" }])).toEqual(["Rook loved: the fire", "Rook wishes: more ships", "DM, what surprised you: They spared the goblin"]);
  });
});

describe("after: taps and blocks (Stage 3/4 contracts)", () => {
  const prep = {
    blocks: { order: ["b1", "b2", "b3"], spares: ["b4"], reveals: [{ blockId: "b2", secretId: "s1", text: "x" }, { blockId: "b3", secretId: "s2", text: "y" }] },
    taps: [{ blockId: "b2", outcome: "He talked", at: "2026-12-01T20:00:00Z" }, { blockId: "b1", outcome: "Saved", at: "2026-12-01T19:00:00Z", note: "Rook" }, { nope: 1 }],
  };
  it("reads taps in time order and skips broken ones", () => {
    const taps = readTaps(prep);
    expect(taps.map((t) => t.blockId)).toEqual(["b1", "b2"]);
    expect(tapLines(taps, new Map([["b1", "Fire"], ["b2", "Ferryman"]]))).toEqual(["Fire → Saved (Rook)", "Ferryman → He talked"]);
  });
  it("missing contracts read as empty", () => {
    expect(readTaps({})).toEqual([]);
    expect(readBlocks(undefined)).toEqual({ order: [], spares: [], reveals: [] });
  });
  it("unused blocks are tonight's blocks with no tap, spares last", () => {
    expect(unusedBlocks(readBlocks(prep), readTaps(prep))).toEqual(["b3", "b4"]);
  });
  it("open threads, hottest first, resolved left out", () => {
    expect(openThreads([row("t1", "B", "thread", "open"), row("t2", "A", "thread", "hot"), row("t3", "C", "thread", "resolved")]).map((t) => t.id)).toEqual(["t2", "t1"]);
  });
});

describe("after: world update cards", () => {
  const story = [row("s1", "Marrow lives", "secret", "hinted"), row("s2", "Ysolde did it", "secret", "hidden"), row("s3", "Old news", "secret", "revealed"), row("t1", "Who burned the mill?", "thread", "hot")];
  const proposals: Proposal[] = [
    { entityId: "n1", name: "Ysolde", type: "npc", role: "met", note: "Offered 50 gp", sources: ["moment"] },
    { entityId: "s3", name: "Old news", type: "secret", role: "revealed", note: "", sources: ["reveal"] },
    { entityId: "i1", name: "Old Pell", type: "npc", role: "met", note: "", sources: ["improvised"] },
  ];
  const blocks = { order: ["b2", "b3"], spares: [], reveals: [{ blockId: "b2", secretId: "s1", text: "" }, { blockId: "b3", secretId: "s2", text: "" }] };
  const taps = [{ blockId: "b2", outcome: "x", at: "t" }];

  const cards = buildUpdates({
    proposals,
    improvised: [{ id: "i1", name: "Old Pell", type: "npc" }],
    story,
    blocks,
    taps,
    published: ["s3"],
    extra: [
      { key: "clock:c1", kind: "clock", entityId: "c1", name: "Guild clock", by: 1, why: "" },
      { key: "thread:new", kind: "thread", name: "Who pays the goblins?", why: "" },
      { key: "thread:dup", kind: "thread", name: "who burned the mill?", why: "" },
    ],
  });

  it("puts secrets first, only for played blocks, and skips ones already revealed", () => {
    expect(cards[0]).toMatchObject({ kind: "secret", entityId: "s1" });
    expect(cards.some((c) => c.kind === "secret" && c.entityId === "s2")).toBe(false);
    expect(cards.some((c) => c.kind === "secret" && c.entityId === "s3")).toBe(false);
  });
  it("offers a secret Run marked revealed but left DM-only, and survives an archived planned reveal", () => {
    const more = buildUpdates({
      proposals: [{ entityId: "s3", name: "Old news", type: "secret", role: "revealed", note: "", sources: ["reveal"] }],
      improvised: [],
      story,
      blocks: { order: ["b9"], spares: [], reveals: [{ blockId: "b9", secretId: "gone", text: "" }] },
      taps: [{ blockId: "b9", outcome: "x", at: "t" }],
      extra: [],
    });
    expect(more.map((c) => c.key)).toEqual(["secret:s3"]);
  });
  it("asks once about improvised NPCs, and drops thread ideas that already exist", () => {
    expect(cards.filter((c) => "entityId" in c && c.entityId === "i1").map((c) => c.kind)).toEqual(["improvised"]);
    expect(cards.filter((c) => c.kind === "thread").map((c) => c.name)).toEqual(["Who pays the goblins?"]);
  });
  it("walks the cards one by one", () => {
    expect(nextUpdate(cards, {})).toBe(cards[0]);
    expect(nextUpdate(cards, { [cards[0].key]: "accepted" })).toBe(cards[1]);
    expect(nextUpdate(cards, Object.fromEntries(cards.map((c) => [c.key, "skipped" as const])))).toBeNull();
  });
  it("marks steps done", () => {
    const after = readAfter({ cooldown: { best: "x" } });
    const s = { transcript: false, after, recap: "", updates: cards, sharedAt: null, shelfIds: ["block:b3"] };
    expect(stepDone("cooldown", s)).toBe(true);
    expect(stepDone("recap", s)).toBe(false);
    expect(stepDone("shelf", { ...s, after: { ...after, shelf: { "block:b3": "shelf" } } })).toBe(true);
  });
});

it("plain recap adds scenes and the best moment to the log draft", () => {
  const r = plainRecap({ taps: ["Fire → Saved"], cooldown: ["DM, best moment: Rook's carry"], logDraft: "**Where we were.** Duskport." });
  expect(r).toBe("**Where we were.** Duskport.\n\n**Scenes.** Fire: Saved.\n\n**Best moment.** Rook's carry");
});

describe("recap text the DM edits (review #351)", () => {
  const md = "**Where we were.** Following @[Captain Orrin Galt](6131ad36-8a9c)'s boat, the party waded into @[The Sunken Chapel](a2e6). Ghouls nearly drowned @[Tamsin Reed](ad77).";
  it("shows plain names with no link codes or bold marks", () => {
    expect(recapPlain(md)).toBe("Where we were. Following Captain Orrin Galt's boat, the party waded into The Sunken Chapel. Ghouls nearly drowned Tamsin Reed.");
  });
  it("puts the wiki links back after an edit", () => {
    const edited = recapPlain(md).replace("Ghouls nearly", "Brine ghouls almost");
    const back = recapLinked(edited, recapLinks(md));
    expect(back).toContain("@[Captain Orrin Galt](6131ad36-8a9c)'s boat");
    expect(back).toContain("almost drowned @[Tamsin Reed](ad77).");
    expect(recapPlain(back)).toBe(edited);
  });
  it("links only the first mention and leaves unknown names alone", () => {
    const back = recapLinked("Tamsin Reed met Tamsin Reed and Mara.", [{ name: "Tamsin Reed", id: "t1" }]);
    expect(back).toBe("@[Tamsin Reed](t1) met Tamsin Reed and Mara.");
  });
  it("never puts a short name inside a longer name's link", () => {
    const back = recapLinked("The Sunken Chapel holds the Sunken idol.", [
      { name: "Sunken", id: "s2" },
      { name: "The Sunken Chapel", id: "c1" },
    ]);
    expect(back).toBe("@[The Sunken Chapel](c1) holds the @[Sunken](s2) idol.");
  });
});

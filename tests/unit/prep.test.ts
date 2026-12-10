import { describe, expect, it } from "vitest";
import { carryForwardSecrets, DEEPEN_FIELDS, deepenDone, partsFor, DEFAULT_SECTIONS, LEGACY_SECTIONS, missing, passMinutes, PASSES, sectionReady, shownSections, stepParts, stepScore, pace, partyNotes, PREP_GOAL_MINUTES, prepScore, readPrep, seedPrep, seedPrepFromStory, STEP_GUIDE, stepMinutes, threadStatus, type StoryRow } from "@/features/sessions/prep";
import { CLOCK_START, formatClock, formatDuration } from "@/features/sessions/prep";

const row = (id: string, type: string, status: string, fields: Record<string, string> = {}): StoryRow => ({
  id,
  name: id,
  type,
  status,
  summary: "",
  fields,
});

describe("prep", () => {
  it("fills the three passes, keeps folded note sections after them, then custom ones", () => {
    const p = readPrep({ sections: [{ key: "custom", title: "Puzzle", hint: "", items: [{ id: "a", text: "Riddle", done: true }] }] });
    expect(p.sections.map((s) => s.key)).toEqual([
      "look_back", "characters", "world_turn", "blocks",
      "strong_start", "deepen",
      "freeze_kit", "review",
      "secrets", "npcs", "idea_shelf", "scenes", "locations", "monsters",
      "custom",
    ]);
    expect(p.sections.at(-1)!.items[0]).toEqual({ id: "a", text: "Riddle", done: true });
    expect(PASSES.flatMap((x) => x.steps)).toEqual(DEFAULT_SECTIONS.map((s) => s.key));
  });

  it("budgets about 20 minutes for Ready to play and 65 in all, each step with how-to text", () => {
    expect(passMinutes(PASSES[0])).toBe(20);
    expect(DEFAULT_SECTIONS.reduce((n, s) => n + stepMinutes(s.key), 0)).toBe(PREP_GOAL_MINUTES);
    for (const s of [...DEFAULT_SECTIONS, ...LEGACY_SECTIONS]) expect(STEP_GUIDE[s.key].how.length).toBeGreaterThan(0);
    for (const s of LEGACY_SECTIONS) expect(stepMinutes(s.key)).toBe(0);
  });

  it("moves old Rewards items into Encounters and rewards, under the new step titles", () => {
    const p = readPrep({
      sections: [
        { key: "monsters", title: "Relevant monsters", hint: "", items: [{ id: "m", text: "Goblins", done: false }] },
        { key: "rewards", title: "Rewards", hint: "", items: [{ id: "r", text: "Lantern", done: true }] },
      ],
    });
    const enc = p.sections.find((s) => s.key === "monsters")!;
    expect(enc.title).toBe("Encounters and rewards");
    expect(enc.items.map((i) => i.text)).toEqual(["Goblins", "Lantern"]);
    expect(p.sections.some((s) => s.key === "rewards")).toBe(false);
  });

  it("never lists folded note sections as steps, even with items", () => {
    const p = readPrep({ sections: [{ key: "scenes", title: "Situations", hint: "", items: [{ id: "x", text: "Will they?", done: false }] }] });
    expect(shownSections(p.sections).map((s) => s.key)).toEqual(DEFAULT_SECTIONS.map((s) => s.key));
    expect(stepScore(readPrep(null)).total).toBe(DEFAULT_SECTIONS.length);
  });

  it("counts a step ready when marked done, and keeps done marks through readPrep", () => {
    const p = readPrep({ done: ["look_back", "look_back", "Bad Key!", 4] });
    expect(p.done).toEqual(["look_back"]);
    const step = (k: string) => p.sections.find((s) => s.key === k)!;
    expect(sectionReady(step("look_back"), p)).toBe(true);
    expect(sectionReady(step("characters"), p)).toBe(false);
    expect(stepParts(step("look_back"), p)).toEqual({ total: 1, done: 1 });
    expect(stepParts(step("deepen"), p)).toEqual({ total: partsFor().length, done: 0 });
    // Only the Done mark counts, so "Not done yet" always reopens a step (ticked notes don't).
    step("characters").items.push({ id: "a", text: "Rook", done: true });
    expect(sectionReady(step("characters"), p)).toBe(false);
  });

  it("drops an old hide flag on the 8 steps, which have no Show control now", () => {
    const p = readPrep({ sections: [{ key: "blocks", title: "x", hint: "", hidden: true, items: [] }] });
    expect(p.sections.find((s) => s.key === "blocks")!.hidden).toBeUndefined();
  });

  it("reads tonight's blocks defensively", () => {
    const a = "11111111-1111-4111-8111-111111111111";
    const b = "22222222-2222-4222-8222-222222222222";
    expect(readPrep({ blocks: { order: [a, a, "nope", b], spares: [b, a], deepen: { [a]: ["read_aloud", "junk"], bad: ["secret"] } } }).blocks).toEqual({
      order: [a, b],
      spares: [],
      deepen: { [a]: ["read_aloud"] },
    });
    expect(readPrep({ blocks: "x" }).blocks).toBeUndefined();
    expect(readPrep(null).blocks).toBeUndefined();
  });

  it("keeps handout drafts per block and type, and drops junk (card #451)", () => {
    const a = "11111111-1111-4111-8111-111111111111";
    const gone = "33333333-3333-4333-8333-333333333333";
    const drafts = { [`${a}.sequence`]: "Puzzle · Sequence\nNine bells", [`${a}.current`]: "letter", [`${a}.Bad Key`]: "x", "nope.letter": "x", [`${a}.own`]: "  ", [`${a}.letter`]: 3, [`${gone}.letter`]: "a block no longer tonight" };
    expect(readPrep({ blocks: { order: [a], spares: [], handoutDrafts: drafts } }).blocks).toEqual({
      order: [a],
      spares: [],
      handoutDrafts: { [`${a}.sequence`]: "Puzzle · Sequence\nNine bells", [`${a}.current`]: "letter" },
    });
    // Every type on every one of tonight's 12 blocks and 4 spares fits.
    const ids = Array.from({ length: 16 }, (_, i) => `${String(i).padStart(8, "0")}-1111-4111-8111-111111111111`);
    const all = Object.fromEntries(ids.flatMap((id) => [...["riddle", "mechanism", "sequence", "logic", "cipher", "matching", "letter", "journal", "map", "notice", "wanted", "own"].map((t) => [`${id}.${t}`, "x"]), [`${id}.current`, "own"]]));
    expect(Object.keys(readPrep({ blocks: { order: ids.slice(0, 12), spares: ids.slice(12), handoutDrafts: all } }).blocks!.handoutDrafts!)).toHaveLength(16 * 13);
  });

  it("counts the block steps ready their own way", () => {
    const ids = ["a", "b", "c"].map((c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`);
    const p = readPrep({ blocks: { order: ids.slice(0, 2), spares: [] } });
    const step = (k: string) => p.sections.find((s) => s.key === k)!;
    expect(sectionReady(step("blocks"), p)).toBe(false);
    p.blocks!.order = ids;
    expect(sectionReady(step("blocks"), p)).toBe(true);
    // Deepen: every item written or skipped, on every block tonight.
    const all = partsFor().map((f) => f.key);
    const fields = { [ids[0]]: Object.fromEntries(DEEPEN_FIELDS.map((f) => [f.key, "text"])) };
    expect(deepenDone(p, ids[0], fields).done).toHaveLength(11);
    expect(sectionReady(step("deepen"), p, fields)).toBe(false);
    p.blocks!.deepen = { [ids[1]]: all, [ids[2]]: all };
    expect(sectionReady(step("deepen"), p, fields)).toBe(true);
    expect(deepenDone(p, ids[1]).done).toHaveLength(11);
    expect(stepParts(step("deepen"), p, fields)).toEqual({ total: 33, done: 33 });
    // A fight block has a Foes part too; old field-key marks still count as their part.
    expect(deepenDone({ blocks: { order: ids, spares: [] } }, ids[0], { [ids[0]]: { block_type: "fight" } }).total).toBe(12);
    expect(readPrep({ blocks: { order: ids, spares: [], deepen: { [ids[0]]: ["npc_lines", "reward", "nope"] } } }).blocks?.deepen).toEqual({ [ids[0]]: ["people", "rewards"] });
    // Spares: a spare block.
    expect(sectionReady(step("freeze_kit"), p)).toBe(false);
    p.blocks!.spares = [ids[0]];
    expect(sectionReady(step("freeze_kit"), p)).toBe(true);
    expect(stepParts(step("freeze_kit"), p)).toEqual({ total: 2, done: 1 });
  });

  it("paces prep against the budget of the steps so far", () => {
    const s = readPrep(null).sections;
    // Strong start (step 5) is open: steps 1-4 budget 20 minutes, Strong start adds 5.
    expect(pace(s, 4, 25)).toEqual({ behind: 0, ahead: 0 });
    expect(pace(s, 4, 30)).toEqual({ behind: 5, ahead: 0 });
    expect(pace(s, 4, 11)).toEqual({ behind: 0, ahead: 9 });
    // A hidden step's budget doesn't count.
    s[2].hidden = true;
    expect(pace(s, 4, 25)).toEqual({ behind: 5, ahead: 0 });
  });

  it("flags threads untouched for 3 sessions", () => {
    const t = threadStatus(
      [row("hot", "thread", "hot", { last_session: "5" }), row("old", "thread", "open", { last_session: "2" }), row("done", "thread", "resolved", { last_session: "1" })],
      5,
    );
    expect(t.find((x) => x.id === "hot")!.stale).toBe(false);
    expect(t.find((x) => x.id === "old")).toMatchObject({ stale: true, sessionsAgo: 3 });
    expect(t.find((x) => x.id === "done")!.stale).toBe(false);
  });

  it("carries unrevealed secrets forward, most important first, with clue counts", () => {
    const rows = [
      row("minor", "secret", "hidden", { importance: "1" }),
      row("major", "secret", "hidden", { importance: "3" }),
      row("hinted", "secret", "hinted", { importance: "1" }),
      row("told", "secret", "revealed", { importance: "3" }),
      row("c1", "clue", "found", { secret: "major" }),
      row("c2", "clue", "unfound", { secret: "major" }),
    ];
    const s = carryForwardSecrets(rows);
    expect(s.map((x) => x.id)).toEqual(["major", "hinted", "minor"]);
    expect(s[0].clues).toEqual({ found: 1, total: 2 });
    expect(carryForwardSecrets(rows, 1)).toHaveLength(1);
  });

  it("seeds an empty prep with secrets as links, and no PC lines to tick", () => {
    const p = seedPrep(readPrep(null), carryForwardSecrets([row("s", "secret", "hidden")]), [{ id: "pc1", name: "Rook" }]);
    expect(p.sections.find((x) => x.key === "secrets")!.items[0].text).toBe("@[s](s)");
    expect(p.sections.find((x) => x.key === "characters")!.items).toEqual([]);
  });

  it("starts Look back from last session's notes", () => {
    const p = seedPrep(readPrep(null), [], [], [{ text: "Brann warned them" }, { text: "Tamsin stole a key" }]);
    expect(p.sections[0].items.map((i) => i.text)).toEqual(["Brann warned them", "Tamsin stole a key"]);
    // Saved Look back items win.
    const saved = readPrep({ sections: [{ key: "look_back", title: "", hint: "", items: [{ id: "x", text: "Mine", done: false }] }] });
    expect(seedPrep(saved, [], [], [{ text: "Brann warned them" }]).sections[0].items.map((i) => i.text)).toEqual(["Mine"]);
  });
});

describe("clock and prep timer (T-05.01.05, T-04.03.04)", () => {
  it("formats the in-world clock by day, time and part of day", () => {
    expect(formatClock(CLOCK_START)).toEqual({ day: 1, time: "08:00", part: "morning" });
    expect(formatClock(CLOCK_START + 8 * 60 + 20)).toEqual({ day: 1, time: "16:20", part: "afternoon" });
    expect(formatClock(2 * 1440 + 22 * 60)).toEqual({ day: 3, time: "22:00", part: "night" });
  });
  it("formats prep durations", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(725)).toBe("12:05");
    expect(formatDuration(3909)).toBe("1:05:09");
  });
  it("keeps valid clock and timer values and drops junk", () => {
    expect(readPrep({ sections: [], clock: 600, prepSeconds: 90 })).toMatchObject({ clock: 600, prepSeconds: 90 });
    const junk = readPrep({ sections: [], clock: -5, prepSeconds: "lots" });
    expect(junk.clock).toBeUndefined();
    expect(junk.prepSeconds).toBeUndefined();
  });
});

describe("attendance (T-04.01.02)", () => {
  const pc = (n: number) => `00000000-0000-4000-8000-0000000000${n}`;
  it("keeps valid marks through readPrep and drops junk", () => {
    const p = readPrep({ sections: [], attendance: { [pc(50)]: "absent", [pc(51)]: "late", bad: "absent", [pc(52)]: "asleep" } });
    expect(p.attendance).toEqual({ [pc(50)]: "absent", [pc(51)]: "late" });
    expect(readPrep({ sections: [] }).attendance).toBeUndefined();
  });
  it("lists who is away or late in party order", () => {
    const pcs = [{ id: pc(50), name: "Rook" }, { id: pc(51), name: "Mira" }, { id: pc(52), name: "Tamsin" }];
    const m = missing({ [pc(52)]: "absent", [pc(50)]: "absent", [pc(51)]: "present" }, pcs);
    expect(m.absent.map((p) => p.name)).toEqual(["Rook", "Tamsin"]);
    expect(m.late).toEqual([]);
  });
});

describe("per-PC prep notes (T-04.02.06)", () => {
  const pcs = [{ id: "a", status: "active" }, { id: "b", status: "absent" }, { id: "c", status: "active" }];
  it("uses last session's attendance when there is one", () => {
    const n = partyNotes(pcs, { lastAttendance: { a: "absent", c: "late" }, needsMoment: new Set(["c"]) });
    expect(n).toEqual({ a: ["absent last time"], b: [], c: ["late last time", "needs a spotlight moment"] });
  });
  it("falls back to the PC's absent status", () => {
    expect(partyNotes(pcs, {}).b).toEqual(["absent last time"]);
  });
});

describe("seedPrepFromStory (campaign home progress bar)", () => {
  it("counts the same seeded steps as the prep page: open secrets and active PCs only", () => {
    const story = [
      row("s1", "secret", "hidden"),
      row("s2", "secret", "revealed"),
      row("p1", "pc", "active"),
      row("p2", "pc", "dead"),
      row("p3", "pc", "retired"),
    ];
    const prep = seedPrepFromStory(readPrep(null), story);
    const items = (key: string) => prep.sections.find((s) => s.key === key)!.items.map((i) => i.id);
    expect(items("secrets")).toEqual(["secret-s1"]);
    expect(prepScore(prep).total).toBe(prepScore(seedPrep(readPrep(null), carryForwardSecrets(story), [row("p1", "pc", "active")])).total);
  });
});

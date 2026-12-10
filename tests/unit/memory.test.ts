import { describe, expect, it } from "vitest";
import { consequencesFor, parseQuickConsequence } from "@/features/memory/consequences";
import { approvedAppearances, buildProposals, improvisedIn, mergeSeeds, readDebrief, type DebriefEvent } from "@/features/memory/debrief";
import { buildDigest, firstAndLast } from "@/features/memory/digest";
import { draftRecap, previouslyOn, recapAsText, recapNotice, sentenceCount } from "@/features/memory/recap";
import { familiarity, generateCards, pickQuiz, rate, type CardSource, type Schedule } from "@/features/memory/trainer";
import { readPrep, type StoryRow } from "@/features/sessions/prep";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ev = (kind: string, text: string, entity_id: string | null = null, n = 0): DebriefEvent => ({
  id: `e${n}${kind}`,
  kind,
  text,
  entity_id,
  created_at: `2026-12-01T20:${String(n).padStart(2, "0")}:00Z`,
});
const index = [
  { id: id(10), name: "Ysolde Varn", type: "npc" },
  { id: id(11), name: "Brann Kettle", type: "npc" },
  { id: id(20), name: "Duskport", type: "location" },
  { id: id(50), name: "Rook", type: "pc" },
  { id: id(70), name: "Ysolde set the fire", type: "secret" },
  { id: id(80), name: "Scorched ledger page", type: "clue" },
  { id: id(60), name: "Who burned the mill?", type: "thread" },
  { id: id(90), name: "Old Pell", type: "npc", tags: ["improvised", "improvised-s5"] },
  { id: id(91), name: "Goblin boss", type: "creature" },
];

describe("debrief proposals", () => {
  const events = [
    ev("note", `Talked to @[Brann Kettle](${id(11)}) about the fire`, null, 1),
    ev("moment", `@[Rook](${id(50)}) arm-wrestled @[Ysolde Varn](${id(10)})`, null, 2),
    ev("reveal", "Revealed to the party", id(70), 3),
    ev("clue", "Clue found", id(80), 4),
    ev("thread", "Thread came up", id(60), 5),
    ev("improvised", `Improvised NPC @[Old Pell](${id(90)})`, id(90), 6),
    ev("note", `Brann again: @[Brann Kettle](${id(11)})`, null, 7),
  ];
  const proposals = buildProposals({
    events,
    combatants: [{ name: "Rook", side: "pc", entityId: id(50) }, { name: "Goblin boss", side: "foe", entityId: id(91) }],
    index,
    locationId: id(20),
  });
  const byName = Object.fromEntries(proposals.map((p) => [p.name, p]));

  it("proposes one row per entity with the strongest role and leaves PCs out", () => {
    expect(byName["Ysolde set the fire"].role).toBe("revealed");
    expect(byName["Scorched ledger page"].role).toBe("found");
    expect(byName["Who burned the mill?"].role).toBe("advanced");
    expect(byName["Goblin boss"].role).toBe("fought");
    expect(byName["Ysolde Varn"].role).toBe("met");
    expect(byName["Old Pell"].role).toBe("met");
    expect(byName["Duskport"].role).toBe("visited");
    expect(byName["Brann Kettle"].role).toBe("mentioned");
    expect(byName["Rook"]).toBeUndefined();
    expect(proposals.filter((p) => p.name === "Brann Kettle")).toHaveLength(1);
  });

  it("keeps the first line as the note, mentions turned to names", () => {
    expect(byName["Brann Kettle"].note).toBe("Talked to Brann Kettle about the fire");
    expect(byName["Ysolde Varn"].note).toBe("Rook arm-wrestled Ysolde Varn");
  });

  it("applies edits and rejections", () => {
    const d = readDebrief({ decisions: { [id(11)]: { status: "rejected" }, [id(10)]: { status: "approved", role: "fought", note: "Duel at dawn" } } });
    const rows = approvedAppearances(proposals, d);
    expect(rows.find((r) => r.entity_id === id(11))).toBeUndefined();
    expect(rows.find((r) => r.entity_id === id(10))).toEqual({ entity_id: id(10), role: "fought", note: "Duel at dawn" });
    expect(rows).toHaveLength(proposals.length - 1);
  });

  it("reads junk safely and finds improvised entities by session tag", () => {
    const d = readDebrief({ decisions: { x: { status: "maybe" } }, seeds: ["a", "", 3], spotlight: { p: 1 }, improvised: { q: "burn" } });
    expect(d.decisions).toEqual({});
    expect(d.seeds).toEqual(["a"]);
    expect(d.spotlight).toEqual({ p: true });
    expect(d.improvised).toEqual({});
    expect(improvisedIn(index, 5).map((e) => e.name)).toEqual(["Old Pell"]);
    expect(improvisedIn(index, 4)).toEqual([]);
  });

  it("puts next-time seeds on top of the next prep without duplicates", () => {
    const once = mergeSeeds(readPrep(null), ["Pell returns with a map", "Bell tolls at midnight"], 5);
    const twice = mergeSeeds(once, ["Pell returns with a map"], 5);
    const read = readPrep(twice);
    expect(read.sections[0].key).toBe("seeds");
    expect(read.sections[0].items.map((i) => i.text)).toEqual(["Pell returns with a map", "Bell tolls at midnight"]);
  });
});

describe("recap", () => {
  const draft = draftRecap({
    startLocation: { id: id(20), name: "Duskport" },
    endLocation: { id: id(22), name: "Saltmarsh Mill" },
    endDate: "4th of Frostfall",
    events: [ev("moment", "tamsin stole the harbormaster's keys")],
    met: [{ id: id(10), name: "Ysolde Varn" }, { id: id(11), name: "Brann Kettle" }],
    fought: [{ id: id(91), name: "Goblin boss" }],
    revealed: [{ id: id(70), name: "Ysolde set the fire." }],
    hotThreads: [{ id: id(60), name: "Who burned the mill?" }],
    worldChanges: "",
  });

  it("drafts three parts with mentions and about five sentences", () => {
    expect(draft).toContain("**Where we were.** The party began in @[Duskport]");
    expect(draft).toContain(`They met @[Ysolde Varn](${id(10)}) and @[Brann Kettle](${id(11)}).`);
    expect(draft).toContain("Tamsin stole the harbormaster's keys.");
    expect(draft).toContain("They learned that Ysolde set the fire.");
    expect(draft).toContain("on 4th of Frostfall");
    expect(draft).toContain("Still open: Who burned the mill?");
    const n = sentenceCount(draft);
    expect(n).toBeGreaterThanOrEqual(5);
    expect(n).toBeLessThanOrEqual(8);
  });

  it("leaves prompts when there is nothing, and drops them from shared text", () => {
    const empty = draftRecap({ startLocation: null, endLocation: null, endDate: "", events: [], met: [], fought: [], revealed: [], hotThreads: [], worldChanges: "" });
    expect(empty).toContain("_Add one line");
    expect(recapAsText(empty, "Session 1")).toBe("Session 1\n\nWhere we were.\n\nWhat happened.\n\nWhere we are now.");
    expect(previouslyOn(empty, "Salt and Ash")).toBe("");
  });

  it("makes a read-aloud version and group-chat text", () => {
    const read = previouslyOn(draft, "Salt and Ash");
    expect(read.startsWith("Previously, on Salt and Ash… The party began in Duskport.")).toBe(true);
    expect(read).not.toContain("Where we were");
    expect(recapAsText(draft, "Session 5")).toContain("They met Ysolde Varn and Brann Kettle.");
  });
});

describe("memory trainer", () => {
  const rows: CardSource[] = [
    { id: id(10), name: "Ysolde Varn", type: "npc", status: "alive", summary: "Harbormaster", fields: { role: "Harbormaster", want: "Bury the ledger", secret: "Set the fire" } },
    { id: id(11), name: "Brann Kettle", type: "npc", status: "alive", summary: "", fields: {} },
    { id: id(70), name: "Ysolde set the fire to hide the ledger", type: "secret", status: "hidden", summary: "", fields: { about: id(10) } },
    { id: id(71), name: "Old secret", type: "secret", status: "revealed", summary: "", fields: {} },
    { id: id(60), name: "Who burned the mill?", type: "thread", status: "hot", summary: "", fields: { stakes: "The guild takes the docks" } },
  ];
  const cards = generateCards(rows, new Map([[id(10), "Ysolde Varn"]]));

  it("only makes cards that have an answer", () => {
    expect(cards.map((c) => `${c.name}:${c.key}`)).toEqual([
      "Ysolde Varn:who", "Ysolde Varn:want", "Ysolde Varn:secret",
      "Ysolde set the fire to hide the ledger:secret", "Who burned the mill?:stakes",
    ]);
    expect(cards[3].question).toBe("Name a secret about Ysolde Varn the players haven't learned.");
  });

  it("adds a face card only for NPCs with a portrait (T-06.06.05)", () => {
    const withFace = generateCards([{ ...rows[0], portrait: "/p.png" }], new Map());
    const face = withFace.find((c) => c.key === "face");
    expect(face).toMatchObject({ question: "Who is this?", answer: "Ysolde Varn · Harbormaster", image: "/p.png" });
    expect(cards.some((c) => c.key === "face")).toBe(false);
  });

  it("spaces knew 1 → 3 → ~8 days, resets on forgot", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    const a = rate(null, "knew", now);
    expect(a.interval_days).toBe(1);
    const b = rate(a, "knew", now);
    expect(b.interval_days).toBe(3);
    const c = rate(b, "knew", now);
    expect(c.interval_days).toBeCloseTo(3 * 2.7, 1);
    const d = rate(c, "forgot", now);
    expect(d).toMatchObject({ reps: 0, lapses: 1, interval_days: 0 });
    expect(new Date(d.due_at).getTime() - now.getTime()).toBe(10 * 60_000);
    expect(rate({ ease: 1.35, interval_days: 2, reps: 2, lapses: 0 }, "fuzzy", now).ease).toBe(1.3);
  });

  it("asks next-prep entities first, then overdue, then new", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    const sched: Schedule[] = [
      { entity_id: id(10), card_key: "who", ease: 2.5, interval_days: 1, reps: 1, lapses: 0, due_at: "2026-12-05T00:00:00Z", last_rating: "knew" },
      { entity_id: id(10), card_key: "want", ease: 2.5, interval_days: 9, reps: 3, lapses: 0, due_at: "2026-12-30T00:00:00Z", last_rating: "knew" },
      { entity_id: id(60), card_key: "stakes", ease: 2.5, interval_days: 1, reps: 1, lapses: 0, due_at: "2026-12-02T00:00:00Z", last_rating: "fuzzy" },
    ];
    const q = pickQuiz(cards, sched, { now, boost: new Set([id(70)]) });
    expect(q.cards.map((c) => `${c.name}:${c.key}`)).toEqual([
      "Ysolde set the fire to hide the ledger:secret",
      "Who burned the mill?:stakes",
      "Ysolde Varn:who",
      "Ysolde Varn:secret",
    ]);
    expect(q.dueCount).toBe(2);
    expect(familiarity(cards, sched)).toBe(40);
  });
});

describe("consequences", () => {
  const c = (n: number, status: string, fields: Record<string, string>): StoryRow => ({ id: id(n), name: `c${n}`, type: "consequence", status, summary: "", fields });
  const rows = [
    c(1, "pending", { trigger: "next session", cause_session: "4" }),
    c(2, "pending", { trigger: "next session", cause_session: "5" }),
    c(3, "pending", { trigger: "session number", trigger_session: "5" }),
    c(4, "pending", { trigger: "party reaches a place", trigger_place: id(20) }),
    c(5, "pending", { trigger: "in-world date", trigger_when: "Midwinter" }),
    c(6, "due", {}),
    c(7, "resolved", { trigger: "next session" }),
  ];

  it("lists what lands this session and what to watch", () => {
    const { due, watch } = consequencesFor(rows, { sessionNumber: 5, locationId: id(20) });
    expect(due.map((d) => d.name)).toEqual(["c1", "c3", "c4", "c6"]);
    expect(watch.map((d) => `${d.name}:${d.why}`)).toEqual(["c2:next session", "c5:Midwinter"]);
  });

  it("parses a quick add", () => {
    expect(parseQuickConsequence(`they burned the granary in @[Duskport](${id(20)}) #fire #Guild`)).toEqual({
      name: "They burned the granary in Duskport",
      tags: ["fire", "guild"],
      affects: id(20),
    });
  });
});

describe("digest", () => {
  it("ranks events, counts regulars and finds the current date", () => {
    const sessions = [
      { id: "s4", number: 4, title: "Fog", play_date: null, in_world_date: "2nd of Frostfall", recap: "" },
      { id: "s5", number: 5, title: "Smoke", play_date: null, in_world_date: "4th of Frostfall", recap: "" },
      { id: "s3", number: 3, title: "Old", play_date: null, in_world_date: "", recap: "" },
    ];
    const events = [
      { ...ev("note", "a note", null, 1), session_id: "s5" },
      { ...ev("reveal", "Revealed to the party", id(70), 2), session_id: "s5" },
      { ...ev("moment", "big moment", null, 3), session_id: "s5" },
      { ...ev("roll", "d20", null, 4), session_id: "s5" },
    ];
    const appearances = [
      { entity_id: id(10), session_id: "s5", role: "met", note: "" },
      { entity_id: id(10), session_id: "s4", role: "met", note: "" },
      { entity_id: id(11), session_id: "s4", role: "mentioned", note: "" },
      { entity_id: id(11), session_id: "s3", role: "mentioned", note: "" },
    ];
    const entities = [
      { id: id(10), name: "Ysolde Varn", type: "npc", status: "dead" },
      { id: id(11), name: "Brann Kettle", type: "npc", status: "alive" },
    ];
    const d = buildDigest({ sessions, events, appearances, entities, range: 2 });
    expect(d.sessions.map((s) => s.number)).toEqual([5, 4]);
    expect(d.sessions[0].top.map((e) => e.kind)).toEqual(["reveal", "moment", "note"]);
    expect(d.regulars.map((r) => `${r.name}:${r.sessions}`)).toEqual(["Ysolde Varn:2", "Brann Kettle:1"]);
    expect(d.changed.map((e) => e.name)).toEqual(["Ysolde Varn"]);
    expect(d.currentDate).toBe("4th of Frostfall");
  });

  it("computes first met and last seen", () => {
    expect(firstAndLast([
      { role: "mentioned", session: { number: 2 } },
      { role: "met", session: { number: 3 } },
      { role: "fought", session: { number: 7 } },
      { role: "mentioned", session: { number: 7 } },
    ])).toEqual({ first: 3, last: 7, count: 3 });
    expect(firstAndLast([])).toBeNull();
  });
});

describe("prep reminder calendar file", () => {
  it("makes an all-day event with an alarm and the quiz link", async () => {
    const { reminderIcs } = await import("@/features/memory/reminder");
    const ics = reminderIcs({
      uid: "s6", title: "Salt and Ash, session 6", date: "2026-12-05", daysBefore: 2,
      prepUrl: "https://x.test/prep", quizUrl: "https://x.test/quiz", prep: { done: 3, total: 9 }, thin: ["Brann"],
      now: new Date("2026-12-02T18:00:00Z"),
    });
    expect(ics).toContain("DTSTART;VALUE=DATE:20261205\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20261206\r\n");
    expect(ics).toContain("SUMMARY:Salt and Ash\\, session 6\r\n");
    expect(ics).toContain("TRIGGER:-P1DT15H\r\n");
    expect(ics.replace(/\r\n /g, "")).toContain("Prep: 3 of 9 steps ready.\\nThin notes: Brann.\\nPrep sheet: https://x.test/prep\\n5-minute memory quiz: https://x.test/quiz");
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
    expect(reminderIcs({ uid: "a", title: "t", date: "2026-12-31", daysBefore: 1, prepUrl: "u", quizUrl: "q", prep: { done: 0, total: 0 } })).toContain("TRIGGER:-PT15H");
    expect(reminderIcs({ uid: "a", title: "t", date: "2026-12-31", daysBefore: 0, prepUrl: "u", quizUrl: "q", prep: { done: 0, total: 0 } })).toContain("DTEND;VALUE=DATE:20270101");
  });
});

describe("recap notice", () => {
  it("names the session and its title", () => {
    expect(recapNotice(5, "Smoke over the mill")).toBe('The recap for session 5, "Smoke over the mill", is up. Open Recaps to read it.');
    expect(recapNotice(6, "  ")).toBe("The recap for session 6 is up. Open Recaps to read it.");
    expect(recapNotice(1, "Session 1")).toBe("The recap for session 1 is up. Open Recaps to read it.");
  });
});

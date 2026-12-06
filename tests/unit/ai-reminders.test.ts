import { describe, expect, it } from "vitest";
import { buildPassages, type SourceEntity } from "@/features/ai/retrieve";
import { reminderPool, sourceHref, visibleReminders } from "@/features/ai/reminders-pick";

const ent = (id: string, name: string, type: string, status = "", md = ""): SourceEntity => ({
  id, name, type, status, md, aliases: [], tags: [], summary: "", fields: {}, visibility: "dm",
});

const entities = [
  ent("t1", "Debt to Varn", "thread", "open", "The party owes Varn 50 gold for the shield."),
  ent("t2", "Old feud", "thread", "resolved", "Settled long ago."),
  ent("s1", "The cult's patron", "secret", "hidden", "The mayor funds the Ash Cult."),
  ent("s2", "Known secret", "secret", "revealed", "Everyone knows this."),
  ent("n1", "Hollowford", "location", "intact", "A mill town by the river."),
];
const sessions = [
  { id: "a", number: 3, title: "", recap: "They fled Hollowford.", in_world_date: "", play_date: null },
  { id: "b", number: 5, title: "", recap: "This session.", in_world_date: "", play_date: null },
];
const events = [
  { id: "e1", session_id: "a", kind: "note", text: "Varn lent them a shield on credit.", entity_id: null },
  { id: "e2", session_id: "b", kind: "note", text: "Today's note.", entity_id: null },
];

describe("smart reminders pool (T-11.04.01)", () => {
  const passages = buildPassages({ entities, sessions, events });
  const pool = reminderPool(passages, { entities, sessions, sessionNumber: 5, focus: "Hollowford market" });
  const ids = pool.map((p) => p.id);

  it("always includes open threads and hidden secrets", () => {
    expect(ids).toContain("t1");
    expect(ids).toContain("s1");
  });
  it("leaves out closed threads and revealed secrets", () => {
    expect(ids).not.toContain("t2");
    expect(ids).not.toContain("s2");
  });
  it("uses only logs from earlier sessions", () => {
    expect(ids).toContain("e1");
    expect(ids).not.toContain("e2");
    expect(pool.some((p) => p.kind === "session" && p.id === "b")).toBe(false);
  });
  it("adds lore that matches the prep", () => {
    expect(ids).toContain("n1");
  });
  it("links each source to its entry or session log", () => {
    const ev = pool.find((p) => p.id === "e1")!;
    expect(sourceHref(ev, "W", "C")).toBe("/w/W/c/C/s/a/log");
    expect(sourceHref(pool.find((p) => p.id === "t1")!, "W", "C")).toBe("/w/W/lore/t1");
  });
});

describe("which reminders show (T-11.04.02)", () => {
  const rows = [
    { id: "1", session_id: "now", status: "open" },
    { id: "2", session_id: "other", status: "open" },
    { id: "3", session_id: "old", status: "snoozed" },
    { id: "4", session_id: "now", status: "snoozed" },
    { id: "5", session_id: "later", status: "snoozed" },
  ];
  it("shows this session's open ones and ones snoozed earlier", () => {
    expect(visibleReminders(rows, "now", new Set(["old"])).map((r) => r.id)).toEqual(["1", "3"]);
  });
});

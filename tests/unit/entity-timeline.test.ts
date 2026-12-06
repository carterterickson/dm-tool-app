import { describe, expect, it } from "vitest";
import { entityTimeline } from "@/features/history/entity-timeline";
import { readCalendar } from "@/features/worldbuilding/calendar";

const cal = readCalendar({});
const s = (n: number, date = "") => ({ id: `s${n}`, number: n, title: `T${n}`, in_world_date: date, campaign_id: "c" });

describe("entity timeline", () => {
  const tl = entityTimeline(cal, "npc1", {
    events: [
      { id: "e1", name: "Born", summary: "", status: "happened", fields: { date: "1180", who: "@[Ysolde](npc1)" } },
      { id: "e2", name: "Fire", summary: "", status: "happened", fields: { date: "3 Deepfrost 1203", place: "npc1" } },
      { id: "e3", name: "Someone else", summary: "", status: "happened", fields: { date: "1190", who: "@[X](other)" } },
      { id: "e4", name: "Undated", summary: "", status: "planned", fields: { who: "@[Ysolde](npc1)" } },
    ],
    sessions: [s(1, "1 Deepfrost 1203"), s(2, "5 Deepfrost 1203"), s(3), s(9, "1 Deepfrost 1203")],
    appearances: [
      { role: "mentioned", note: "", session_id: "s1" },
      { role: "met", note: "Hired the party", session_id: "s2" },
      { role: "mentioned", note: "", session_id: "s2" },
    ],
    log: [
      { kind: "note", text: "Hired the party", session_id: "s2", created_at: "2026-01-01" },
      { kind: "reveal", text: "Her ring", session_id: "s3", created_at: "2026-01-02" },
    ],
  });

  it("puts this entry's events and sessions on the in-world calendar, oldest first", () => {
    expect(tl.world.map((w) => w.name)).toEqual(["Born", "Session 1: T1", "Fire", "Session 2: T2"]);
    expect(tl.world[2].when).toBe("3 Deepfrost 1203");
    expect(tl.undatedEvents.map((e) => e.name)).toEqual(["Undated"]);
  });

  it("lists table sessions newest first, strongest role first, notes without repeats", () => {
    expect(tl.table.map((t) => t.session.number)).toEqual([3, 2, 1]);
    expect(tl.table[1].roles).toEqual(["met", "mentioned"]);
    expect(tl.table[1].notes).toEqual([{ kind: "met", text: "Hired the party" }]);
    expect(tl.summary).toEqual({ sessions: [1, 2, 3], first: 2, firstWord: "met", last: 3 });
  });

  it("is empty for an entry nobody has touched", () => {
    const empty = entityTimeline(cal, "x", { events: [], sessions: [], appearances: [], log: [] });
    expect(empty).toMatchObject({ world: [], table: [], summary: null });
  });
});

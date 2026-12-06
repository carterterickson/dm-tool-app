import { describe, expect, it } from "vitest";
import { PRESETS, readCalendar } from "@/features/worldbuilding/calendar";
import { aboutEntity, autoZoom, buildTimeline, groupTimeline, type TimelineEvent } from "@/features/worldbuilding/timeline";
import { filledCount, isThin, mentionedIn, orphans, promptsFor, thinUpcoming, type HealthRow } from "@/features/worldbuilding/health";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const cal = readCalendar({ ...PRESETS.twelve.fields, eras: "Age of Ash = 0 - 1100\nAge of Salt = 1101 -" });

describe("timeline", () => {
  const events: TimelineEvent[] = [
    { id: "e1", name: "The Sundering", summary: "", status: "happened", fields: { date: "1050", end: "1061" } },
    { id: "e2", name: "Mill fire", summary: "", status: "happened", fields: { date: "3 Harvest 1203", place: id(22), who: `@[Ysolde](${id(10)}) lit it` } },
    { id: "e3", name: "Someday", summary: "", status: "rumored", fields: { date: "long ago" } },
  ];
  const sessions = [
    { id: "s1", number: 4, title: "Smoke", in_world_date: "5 Harvest 1203", campaign_id: "c" },
    { id: "s2", number: 5, title: "", in_world_date: "", campaign_id: "c" },
  ];
  it("places events and sessions in order and keeps undated ones apart", () => {
    const t = buildTimeline(cal, events, sessions);
    expect(t.items.map((i) => i.name)).toEqual(["The Sundering", "Mill fire", "Session 4: Smoke"]);
    expect(t.items[0].end).toEqual({ year: 1061, month: 0, day: 1 });
    expect(t.undated.map((u) => u.name)).toEqual(["Someday"]);
  });
  it("groups by era and zoom", () => {
    const t = buildTimeline(cal, events, sessions);
    expect(autoZoom(t.items)).toBe("decade");
    const g = groupTimeline(t.items, "century", cal);
    expect(g.map((x) => [x.era, x.bucket, x.items.length])).toEqual([["Age of Ash", "1000–1099", 1], ["Age of Salt", "1200–1299", 2]]);
    expect(groupTimeline(t.items, "month", cal).at(-1)?.bucket).toBe("Harvest 1203");
  });
  it("finds events about one entity", () => {
    expect(aboutEntity(events, id(10)).map((e) => e.id)).toEqual(["e2"]);
    expect(aboutEntity(events, id(22)).map((e) => e.id)).toEqual(["e2"]);
  });
});

describe("world health", () => {
  const rows: HealthRow[] = [
    { id: id(1), name: "Thin NPC", type: "npc", summary: "", fields: { role: "guard" } },
    { id: id(2), name: "Full NPC", type: "npc", summary: "A smuggler", fields: { role: "smuggler", want: "money" } },
    { id: id(3), name: "Lonely place", type: "location", summary: "x", fields: {} },
    { id: id(4), name: "Calendar", type: "calendar", summary: "", fields: {} },
  ];
  it("counts filled fields and flags thin entries", () => {
    expect(filledCount(rows[1])).toBe(3);
    expect(isThin(rows[0])).toBe(true);
    expect(isThin(rows[1])).toBe(false);
  });
  it("finds thin entries linked from next session's prep", () => {
    const prep = { sections: [{ key: "npcs", items: [{ id: "a", text: `Talk to @[Thin NPC](${id(1)}) and @[Full NPC](${id(2)})`, done: false }] }] };
    const up = mentionedIn(prep);
    expect([...up]).toEqual([id(1), id(2)]);
    expect(thinUpcoming(rows, up).map((r) => r.name)).toEqual(["Thin NPC"]);
  });
  it("finds orphans but ignores tool types", () => {
    expect(orphans(rows, [{ source_id: id(1), target_id: id(2) }]).map((r) => r.name)).toEqual(["Lonely place"]);
  });
  it("has prompts for every type", () => {
    expect(promptsFor("npc")[0]).toMatch(/want/);
    expect(promptsFor("whatever").length).toBeGreaterThan(0);
  });
});

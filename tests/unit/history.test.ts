import { describe, expect, it } from "vitest";
import { activity, byDay, diffSnapshots, lineDiff, snapshotOf } from "@/features/history/diff";

const snap = (over: Record<string, unknown> = {}, secret: unknown = {}) =>
  snapshotOf({ name: "Ysolde", type: "npc", summary: "", status: "", tags: [], aliases: [], visibility: "dm", body: { md: "" }, fields: {}, ...over }, secret);

describe("history diff", () => {
  it("diffs lines with an LCS", () => {
    expect(lineDiff("a\nb\nc", "a\nx\nc")).toEqual([
      { op: "same", text: "a" },
      { op: "del", text: "b" },
      { op: "add", text: "x" },
      { op: "same", text: "c" },
    ]);
    expect(lineDiff("", "new")).toEqual([{ op: "add", text: "new" }]);
  });

  it("lists changed fields by label, text as a line diff, DM notes marked", () => {
    const before = snap({ name: "Ysolde", fields: { role: "Clerk" }, body: { md: "one" } }, { md: "s1", fields: { secret: "old" } });
    const after = snap({ name: "Ysolde Varn", fields: { role: "Harbormaster", want: "Money" }, body: { md: "one\ntwo" } }, { md: "s1", fields: { secret: "new" } });
    const changes = diffSnapshots(before, after);
    expect(changes.map((c) => c.label)).toEqual(["Name", "Role", "Wants", "Text", "Secret"]);
    expect(changes.find((c) => c.label === "Role")).toMatchObject({ before: "Clerk", after: "Harbormaster" });
    expect(changes.find((c) => c.label === "Text")?.lines?.at(-1)).toEqual({ op: "add", text: "two" });
    expect(changes.find((c) => c.label === "Secret")?.dm).toBe(true);
    expect(diffSnapshots(before, before)).toEqual([]);
  });

  it("reads junk safely", () => {
    expect(snapshotOf(null, "x")).toMatchObject({ name: "", tags: [], md: "", fields: {}, dmMd: "" });
  });

  it("builds this week's activity: new, edited and deleted, newest first", () => {
    const since = "2026-11-25T00:00:00Z";
    const items = activity(
      [
        { id: "a", name: "A", type: "npc", created_at: "2026-11-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z" },
        { id: "b", name: "B", type: "npc", created_at: "2026-11-30T00:00:00Z", updated_at: "2026-11-30T00:00:00Z" },
        { id: "c", name: "Old", type: "npc", created_at: "2026-10-01T00:00:00Z", updated_at: "2026-10-02T00:00:00Z" },
      ],
      [{ entity_id: "d", name: "D", type: "npc", created_at: "2026-12-02T00:00:00Z" }],
      since,
    );
    expect(items.map((i) => `${i.id}:${i.kind}`)).toEqual(["d:deleted", "a:edited", "b:new"]);
    const days = byDay(items, new Date("2026-12-02T12:00:00"));
    expect(byDay(items, null)[0][0]).not.toBe("Today");
    expect(days[0][0]).toBe("Today");
  });
});

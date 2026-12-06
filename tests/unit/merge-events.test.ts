import { describe, expect, it } from "vitest";
import { mergeEvents } from "@/features/cockpit/merge-events";

const ev = (id: string, at: string) => ({ id, kind: "note", text: id, entity_id: null, created_at: at });

describe("cockpit event log", () => {
  it("shows server-logged story events alongside local ones without duplicates", () => {
    const server = [ev("a", "2026-12-02T10:00:00Z"), ev("tick", "2026-12-02T10:05:00Z")];
    const local = [ev("a", "2026-12-02T10:00:00Z"), ev("b", "2026-12-02T10:02:00Z")];
    expect(mergeEvents(server, local).map((e) => e.id)).toEqual(["a", "b", "tick"]);
    expect(mergeEvents(server, [])).toBe(server);
  });
});

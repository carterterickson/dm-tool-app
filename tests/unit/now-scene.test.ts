import { describe, expect, it } from "vitest";
import { nowAndNext } from "@/features/cockpit/now";
import { readPrep } from "@/features/sessions/prep";
import type { SceneRow } from "@/features/scenes/scene";

const scene = (id: string, order: number, status = "ready", kind = "social"): SceneRow => ({ id, name: `Scene ${id}`, status, summary: "", fields: { order: String(order), kind } });

describe("nowAndNext", () => {
  it("puts the first open scene in focus and lines up the next two", () => {
    const r = nowAndNext([scene("c", 3), scene("a", 1, "played"), scene("b", 2), scene("d", 4, "maybe"), scene("e", 5)], readPrep(null));
    expect(r.now?.id).toBe("b");
    expect(r.next.map((n) => n.id)).toEqual(["c", "d"]);
  });

  it("falls back to unticked strong start and potential scenes in prep", () => {
    const prep = readPrep({
      sections: [
        { key: "strong_start", items: [{ id: "s1", text: "Fire bells", done: true }] },
        { key: "scenes", items: [{ id: "p1", text: "Goblins in the mill", done: false }, { id: "p2", text: "Thugs at the inn", done: false }] },
        { key: "npcs", items: [{ id: "n1", text: "Brann", done: false }] },
      ],
    });
    const r = nowAndNext([scene("x", 1, "skipped")], prep);
    expect(r.now).toMatchObject({ kind: "prep", id: "p1", text: "Goblins in the mill" });
    expect(r.next.map((n) => n.id)).toEqual(["p2"]);
  });

  it("is empty when nothing is left", () => {
    expect(nowAndNext([], readPrep(null))).toEqual({ now: undefined, next: [] });
  });
});

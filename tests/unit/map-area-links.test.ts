import { describe, expect, it } from "vitest";
import { carryAreaLinks, type FogArea } from "@/features/maps/state";

const box = (id: string, x: number, y: number, w: number, h: number, entityId?: string): FogArea => ({
  id, label: id, entityId, points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }],
});

describe("carryAreaLinks", () => {
  it("keeps a room link when the room is redrawn in the same place", () => {
    const out = carryAreaLinks([box("b-room-0", 0, 0, 10, 10, "room-a")], [box("b-room-0", 0, 0, 10, 10)]);
    expect(out[0].entityId).toBe("room-a");
  });
  it("follows the room when the rooms are numbered in a new order", () => {
    const old = [box("b-room-0", 0, 0, 10, 10, "room-a"), box("b-room-1", 20, 0, 10, 10, "room-b")];
    const fresh = [box("b-room-0", 20, 0, 12, 10), box("b-room-1", 0, 0, 10, 12)];
    const out = carryAreaLinks(old, fresh);
    expect(out.find((a) => a.id === "b-room-1")?.entityId).toBe("room-a");
    expect(out.find((a) => a.id === "b-room-0")?.entityId).toBe("room-b");
  });
  it("drops the link when the room is gone", () => {
    const out = carryAreaLinks([box("b-room-0", 0, 0, 10, 10, "room-a")], [box("b-room-0", 50, 50, 10, 10)]);
    expect(out[0].entityId).toBeUndefined();
  });
});

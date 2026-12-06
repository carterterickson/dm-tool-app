import { describe, expect, it } from "vitest";
import { liveOnly, pushRecent, readSeen, toggleFav } from "@/features/lore/recent";

const a = { id: "a", name: "Ysolde", type: "npc" };
const b = { id: "b", name: "Eel", type: "location" };

describe("recently viewed and favorites", () => {
  it("puts the newest first without duplicates and caps the list", () => {
    expect(pushRecent([a, b], b).map((s) => s.id)).toEqual(["b", "a"]);
    const many = Array.from({ length: 10 }, (_, i) => ({ id: `${i}`, name: `${i}`, type: "npc" }));
    expect(many.reduce((l, s) => pushRecent(l, s), [] as typeof many)).toHaveLength(10);
  });
  it("toggles favorites", () => {
    expect(toggleFav([a], b)).toEqual([a, b]);
    expect(toggleFav([a, b], a)).toEqual([b]);
  });
  it("drops malformed storage and deleted entries, and uses current names", () => {
    expect(readSeen("not json")).toEqual([]);
    expect(readSeen(JSON.stringify([a, { id: 3 }]))).toEqual([a]);
    expect(liveOnly([a, b], new Map([["a", { name: "Ysolde Varn", type: "npc" }]]))).toEqual([{ id: "a", name: "Ysolde Varn", type: "npc" }]);
  });
});

import { describe, expect, it } from "vitest";
import { filterReveal } from "@/features/players/reveal-filter";

const rows = [
  { id: "1", name: "Mara Vell", type: "npc", tier: "full" },
  { id: "2", name: "The Drowned Bell", type: "place", tier: "hidden" },
  { id: "3", name: "Saltmarch Watch", type: "faction", tier: "name" },
  { id: "4", name: "Old Mara's Hut", type: "place", tier: "partial" },
];

describe("filterReveal", () => {
  it("shows everything with no search or level", () => {
    expect(filterReveal(rows, "", "")).toHaveLength(4);
  });
  it("searches names and types, ignoring case", () => {
    expect(filterReveal(rows, "mara", "").map((r) => r.id)).toEqual(["1", "4"]);
    expect(filterReveal(rows, "PLACE", "").map((r) => r.id)).toEqual(["2", "4"]);
  });
  it("filters by level", () => {
    expect(filterReveal(rows, "", "hidden").map((r) => r.id)).toEqual(["2"]);
    expect(filterReveal(rows, "mara", "partial").map((r) => r.id)).toEqual(["4"]);
  });
});

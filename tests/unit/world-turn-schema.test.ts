import { describe, expect, it } from "vitest";
import { approvedEvents } from "@/features/story/world-turn-schema";

const npc = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const place = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ev = (values: Record<string, string>) => ({ text: "Mara sails north", source: npc, rumor: true, effects: [{ kind: "field", entity: npc, values }] });

// #299: approving NPC agenda events failed because the schema demanded next_moves, whereabouts AND mood.
describe("world turn approval schema", () => {
  it("accepts an NPC move that sets only some agenda fields", () => {
    expect(() => approvedEvents.parse([ev({ next_moves: "" }), ev({ next_moves: "Buy a boat", whereabouts: place })])).not.toThrow();
  });
  it("still refuses fields outside the agenda", () => {
    expect(() => approvedEvents.parse([ev({ secret_plan: "x" })])).toThrow();
  });
});

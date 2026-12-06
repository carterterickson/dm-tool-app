import { describe, expect, it } from "vitest";
import { KIND_KEYS, KINDS, proposalFrom, refineLine } from "@/features/ai/brainstorm-kinds";
import { typeDef } from "@/features/lore/registry";

describe("brainstorm kinds", () => {
  it("covers the plan's option types", () => {
    expect(KIND_KEYS).toEqual(expect.arrayContaining(["npc", "place", "hook", "twist", "motive", "room", "puzzle", "names", "rumor"]));
  });
  it("saves every kind as a real lore type", () => {
    for (const k of KIND_KEYS) expect(typeDef(KINDS[k].type).key).toBe(KINDS[k].type);
  });
});

describe("refineLine", () => {
  it("names the option to riff on, and the PC to tie in", () => {
    expect(refineLine("more", { n: 3 })).toContain("#3");
    expect(refineLine("pc", { pc: "Mira" })).toContain("Mira");
    expect(refineLine("darker", {})).toContain("darker");
  });
});

describe("proposalFrom", () => {
  it("turns an option into an AI draft for the approval inbox", () => {
    const p = proposalFrom({ title: "The Ember Widow", summary: "A smith's widow who sells cult secrets.", details: "Wants revenge." }, "npc", "someone in Hollowford");
    expect(p).toEqual({
      entity_type: "npc",
      name: "The Ember Widow",
      body: "A smith's widow who sells cult secrets.\n\nWants revenge.",
      cite: "AI brainstorm (NPC): someone in Hollowford",
    });
  });
  it("keeps within the proposal table's limits", () => {
    const p = proposalFrom({ title: "x".repeat(300), summary: "", details: "" }, "hook", "y".repeat(600));
    expect(p.name.length).toBe(200);
    expect(p.cite.length).toBeLessThanOrEqual(500);
    expect(p.body.length).toBeGreaterThan(0);
  });
});

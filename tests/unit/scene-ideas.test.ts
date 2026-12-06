import { describe, expect, it } from "vitest";
import { castFor } from "@/features/cockpit/cast";
import { sceneDraft } from "@/features/scenes/scene-ideas";
import { readPrep } from "@/features/sessions/prep";

const known = [
  { id: "00000000-0000-4000-8000-000000000001", name: "Ysolde Varn", type: "npc" },
  { id: "00000000-0000-4000-8000-000000000002", name: "Brann Kettle", type: "npc" },
  { id: "00000000-0000-4000-8000-000000000003", name: "Duskport", type: "location" },
];

describe("sceneDraft", () => {
  it("fills scene fields and links existing names", () => {
    const d = sceneDraft(
      {
        name: "Ashes",
        summary: "A fire",
        kind: "social",
        goal: "Find the arsonist",
        cast: ["Ysolde Varn", "A nervous clerk"],
        read_aloud: "Smoke.",
        dialogue: ["Ysolde Varn: Name your price.", "If they press: she leaves."],
        outcomes: ["They head to Duskport"],
      },
      known,
    );
    expect(d.fields.cast).toBe("@[Ysolde Varn](00000000-0000-4000-8000-000000000001), A nervous clerk");
    expect(d.fields.dialogue).toBe("@[Ysolde Varn](00000000-0000-4000-8000-000000000001): Name your price.\nIf they press: she leaves.");
    expect(d.fields.outcomes).toBe("They head to @[Duskport](00000000-0000-4000-8000-000000000003)");
    expect(d.fields.kind).toBe("social");
  });
  it("drops an unknown kind", () => {
    expect(sceneDraft({ name: "x", summary: "", kind: "heist", goal: "", cast: [], read_aloud: "", dialogue: [], outcomes: [] }, known).fields.kind).toBe("");
  });
});

describe("castFor", () => {
  it("lists NPCs from open scenes first, then prep", () => {
    const prep = readPrep(null);
    prep.sections.find((s) => s.key === "npcs")!.items.push({ id: "i", text: "@[Brann Kettle](00000000-0000-4000-8000-000000000002)", done: false });
    const scenes = [
      { id: "s1", name: "At the Eel", status: "ready", summary: "", fields: { cast: "@[Ysolde Varn](00000000-0000-4000-8000-000000000001)" } },
      { id: "s2", name: "Old", status: "played", summary: "", fields: { cast: "@[Brann Kettle](00000000-0000-4000-8000-000000000002)" } },
    ];
    const r = castFor(prep, scenes, known);
    expect(r.fallback).toBe(false);
    expect(r.rows).toEqual([
      { id: "00000000-0000-4000-8000-000000000001", name: "Ysolde Varn", where: "At the Eel" },
      { id: "00000000-0000-4000-8000-000000000002", name: "Brann Kettle", where: "Prep" },
    ]);
  });
  it("falls back to the world's NPCs when nothing is linked", () => {
    const r = castFor(readPrep(null), [], known);
    expect(r.fallback).toBe(true);
    expect(r.rows.map((x) => x.name)).toEqual(["Brann Kettle", "Ysolde Varn"]);
  });
});

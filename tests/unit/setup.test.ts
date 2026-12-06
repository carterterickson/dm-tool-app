import { describe, expect, it } from "vitest";
import { createsFor, emptyDraft, lines, progress, readDraft, sessionZeroPrep } from "@/features/setup/wizard";

describe("campaign setup wizard (F-02.01)", () => {
  it("turns truths into lore notes, at most seven, bullets stripped", () => {
    const d = { ...emptyDraft(), truths: "- The sea rises\n\n2. The guild owns the docks\n" + Array.from({ length: 8 }, (_, i) => `Truth ${i}`).join("\n") };
    expect(lines(d.truths).slice(0, 2)).toEqual(["The sea rises", "The guild owns the docks"]);
    const made = createsFor("truths", d);
    expect(made).toHaveLength(7);
    expect(made[0]).toMatchObject({ type: "lore", name: "The sea rises", tags: ["setup", "truth"] });
  });

  it("starting place makes a location plus its named people", () => {
    const d = emptyDraft();
    d.town = { name: "Duskport", aspects: "Stilts\nBells\nTar\nExtra", npcs: [{ name: "Ysolde", note: "Harbormaster" }, { name: "", note: "ignored" }, { name: "Brann", note: "" }] };
    const made = createsFor("town", d);
    expect(made.map((m) => [m.type, m.name])).toEqual([["location", "Duskport"], ["npc", "Ysolde"], ["npc", "Brann"]]);
    expect(made[0].fields).toEqual({ aspects: "Stilts\nBells\nTar", who: "Ysolde, Brann" });
    expect(made[1].fields.role).toBe("Harbormaster");
  });

  it("sites and threats skip blank rows; threat doom goes in a DM field", () => {
    const d = emptyDraft();
    d.sites[1] = { name: "The mill", note: "Smoke every night" };
    d.fronts = [{ name: "Tide Guild", goal: "Own the dry land", doom: "Flood the low town" }, { name: "", goal: "x", doom: "" }];
    expect(createsFor("sites", d)).toEqual([{ type: "location", name: "The mill", summary: "Smoke every night", tags: ["setup", "adventure-site"], fields: {} }]);
    expect(createsFor("fronts", d)).toEqual([{ type: "front", name: "Tide Guild", summary: "Own the dry land", tags: ["setup"], fields: { impulse: "Own the dry land", doom: "Flood the low town" } }]);
    expect(createsFor("pitch", d)).toEqual([]);
  });

  it("session zero prep puts the agenda first and hides the usual sections", () => {
    const p = sessionZeroPrep(["Lines and veils", "Make characters"]);
    expect(p.sections[0].title).toBe("Session zero agenda");
    expect(p.sections[0].items.map((i) => i.text)).toEqual(["Lines and veils", "Make characters"]);
    expect(p.sections.slice(1).every((s) => s.hidden && s.items.length === 0)).toBe(true);
  });

  it("restores a saved draft safely and counts progress without the optional last step", () => {
    const d = readDraft({ pitch: 5, truths: "A", town: { npcs: [{ name: "X" }] }, fronts: [], agenda: ["a", 2] });
    expect(d.pitch).toBe("");
    expect(d.town.npcs).toHaveLength(3);
    expect(d.town.npcs[0].name).toBe("X");
    expect(d.fronts).toHaveLength(1);
    expect(d.agenda).toEqual(["a"]);
    expect(readDraft(null)).toEqual(emptyDraft());
    expect(progress(["pitch", "truths", "later"])).toEqual({ done: 2, total: 7 });
  });
});

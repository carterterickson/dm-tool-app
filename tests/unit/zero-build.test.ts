import { describe, expect, it } from "vitest";
import { BUILD_KEYS, mergeGuideFields, BUILD_MINUTES, BUILD_STEPS, castTargets, castWarnings, pickedConflicts, stepDone, togglePick } from "@/features/zero/build";
import { TYPES } from "@/features/lore/registry";

const row = (id: string, type: string, fields: Record<string, string> = {}) => ({ id, name: id, type, summary: "", fields });

describe("Session −1/0 build steps", () => {
  it("has six steps in the books' order, about 90 minutes", () => {
    expect(BUILD_STEPS.map((s) => s.key)).toEqual(["givens", "genre", "features", "cast", "conflicts", "pick"]);
    expect(BUILD_MINUTES).toBe(90);
  });

  it("writes only fields the campaign guide knows, so they save", () => {
    const guide = TYPES.find((t) => t.key === "campaign_guide")!;
    const keys = new Set(guide.fields.map((f) => f.key));
    for (const s of BUILD_STEPS) for (const f of s.fields) expect(keys.has(f.key)).toBe(true);
    expect(keys.has("conflicts_picked") && keys.has("session_one")).toBe(true);
  });

  it("asks for one faction and two NPCs and places per player", () => {
    expect(castTargets(6)).toEqual({ faction: 6, npc: 12, location: 12 });
    expect(castTargets(0).faction).toBe(1);
  });

  it("keeps picks only while the conflict is still listed, and toggles them", () => {
    const f = { conflicts: "A\nB\nC", conflicts_picked: "B\nGone" };
    expect(pickedConflicts(f)).toEqual(["B"]);
    expect(togglePick(f, "A")).toBe("B\nA");
    expect(togglePick(f, "B")).toBe("");
  });

  it("marks a step started once it has something in it", () => {
    expect(stepDone("genre", { genre: "Swampy port" }, [])).toBe(true);
    expect(stepDone("features", {}, [])).toBe(false);
    expect(stepDone("cast", {}, [row("a", "npc")])).toBe(true);
    expect(stepDone("pick", { conflicts: "A", conflicts_picked: "A" }, [])).toBe(false);
    expect(stepDone("pick", { conflicts: "A", conflicts_picked: "A", session_one: "A" }, [])).toBe(true);
    expect(stepDone("pick", { conflicts: "A\nB", conflicts_picked: "B", session_one: "A" }, [])).toBe(false);
  });

  it("warns when no faction opposes another and when NPCs have no faction", () => {
    expect(castWarnings([row("f1", "faction"), row("f2", "faction"), row("n", "npc")])).toEqual([
      "No faction opposes another yet. Pick two that want the same thing.",
      "1 NPC has no faction yet.",
    ]);
    expect(castWarnings([row("f1", "faction", { rivals: "@[B](x)" }), row("f2", "faction"), row("n", "npc", { member_of: "f1" })])).toEqual([]);
  });

  it("lets each form clear its own fields without touching the other's", () => {
    const cur = { tone: "Grim", conflicts_picked: "A", genre: "Port" };
    const isBuild = (k: string) => BUILD_KEYS.includes(k);
    expect(mergeGuideFields(cur, { conflicts_picked: "" }, {}, isBuild)).toEqual({ tone: "Grim", genre: "Port" });
    // A stale build value sent by the guide form is ignored.
    expect(mergeGuideFields(cur, { tone: "Light", genre: "Old" }, { tone: "Light", genre: "Old" }, (k) => !isBuild(k))).toEqual({ tone: "Light", conflicts_picked: "A", genre: "Port" });
  });
});

import { describe, expect, it } from "vitest";
import { BLOCK_JOBS, BLOCK_TYPES, blockFields, fieldApplies, filterBlocks, questionKey, sortedTypes, typeForScene, type BlockCard } from "@/features/blocks/catalog";
import { STARTER_BLOCKS } from "@/features/blocks/starter";
import { startFromStarter } from "@/features/blocks/start";
import { LORE_TYPES, splitFields, typeDef } from "@/features/lore/registry";

describe("block catalog", () => {
  it("has the 11 types, each with variants that ask their own questions, and 5 jobs", () => {
    expect(BLOCK_TYPES.map((t) => t.label)).toEqual(["Fight", "Chase", "Heist or sneak", "Talk", "Investigate", "Explore", "Travel", "Puzzle", "Trap or hazard", "Downtime", "Story moment"]);
    for (const t of BLOCK_TYPES) {
      expect(t.variants.length).toBeGreaterThanOrEqual(3);
      for (const v of t.variants) expect(v.questions.length).toBeGreaterThanOrEqual(2);
    }
    expect(BLOCK_JOBS.map((j) => j.label)).toEqual(["Hook", "Obstacle", "Reveal", "Showdown", "Breather"]);
    const talk = BLOCK_TYPES.find((t) => t.key === "talk")!;
    expect(talk.variants.map((v) => v.key)).toEqual(["bargain", "persuade", "interrogate", "con", "intrigue", "trial"]);
    expect(talk.variants.find((v) => v.key === "interrogate")!.questions.map((q) => q.label)).toEqual(["What they know", "The lie they tell first", "What cracks them"]);
  });

  it("lists types by group, then by name, and filters as you type", () => {
    const groups = sortedTypes();
    expect(groups.map((g) => g.group)).toEqual(["Action", "People", "Places", "Challenges", "Pause and story"]);
    expect(groups[0].types.map((t) => t.label)).toEqual(["Chase", "Fight", "Heist or sneak"]);
    expect(sortedTypes("tal").flatMap((g) => g.types.map((t) => t.key))).toEqual(["talk"]);
    // A variant name finds its type too.
    expect(sortedTypes("interrogate").flatMap((g) => g.types.map((t) => t.key))).toEqual(["talk"]);
  });

  it("stores as a world entity that stays off the Wiki's type list", () => {
    const def = typeDef("block");
    expect(def.scope).toBe("world");
    expect(LORE_TYPES.some((t) => t.key === "block")).toBe(false);
    const keys = blockFields().map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("shows only the chosen variant's questions, and monsters only for action types", () => {
    const fields = blockFields();
    const shown = fields.filter((f) => fieldApplies(f, { block_type: "talk", variant: "interrogate" })).map((f) => f.key);
    expect(shown).toContain(questionKey("talk", "interrogate", "knows"));
    expect(shown).not.toContain(questionKey("talk", "bargain", "offer"));
    expect(shown).not.toContain("foes");
    expect(fields.filter((f) => fieldApplies(f, { block_type: "fight", variant: "ambush" })).map((f) => f.key)).toContain("foes");
  });

  it("saves the variant answers as DM-only and type, variant and job as open fields", () => {
    const { open, dm } = splitFields("block", { block_type: "talk", variant: "interrogate", job: "reveal", [questionKey("talk", "interrogate", "knows")]: "Who rowed out", goal: "Find out" });
    expect(open).toEqual({ block_type: "talk", variant: "interrogate", job: "reveal", goal: "Find out" });
    expect(dm).toEqual({ talk_interrogate_knows: "Who rowed out" });
  });

  it("finds a Talk + Interrogate block under Talk and under Reveal", () => {
    const list: BlockCard[] = [
      { id: "1", name: "Squeeze Old Pell", summary: "", type: "talk", variant: "interrogate", job: "reveal", source: "world" },
      { id: "2", name: "Ghouls", summary: "", type: "fight", variant: "ambush", job: "showdown", source: "world" },
    ];
    expect(filterBlocks(list, { type: "talk" }).map((b) => b.id)).toEqual(["1"]);
    expect(filterBlocks(list, { job: "reveal" }).map((b) => b.id)).toEqual(["1"]);
    expect(filterBlocks(list, { type: "talk", job: "showdown" })).toEqual([]);
  });

  it("maps old scenes and encounters onto block types", () => {
    expect(typeForScene("social")).toBe("talk");
    expect(typeForScene("combat")).toBe("fight");
    expect(typeForScene(undefined)).toBe("story moment");
  });
});

describe("starter library", () => {
  it("has the 40 strong starts and 10 quest templates, all with a real type, variant and job", () => {
    expect(STARTER_BLOCKS).toHaveLength(50);
    expect(STARTER_BLOCKS.filter((b) => b.job === "hook")).toHaveLength(40);
    expect(new Set(STARTER_BLOCKS.map((b) => b.id)).size).toBe(50);
    for (const b of STARTER_BLOCKS) {
      const t = BLOCK_TYPES.find((x) => x.key === b.type);
      expect(t, b.name).toBeDefined();
      expect(t!.variants.some((v) => v.key === b.variant), `${b.name}: ${b.variant}`).toBe(true);
      expect(BLOCK_JOBS.some((j) => j.key === b.job)).toBe(true);
    }
  });

  it("opens a starter in the flow with everything but the details filled", () => {
    const s = startFromStarter("starter-city-1")!;
    expect(s).toMatchObject({ type: "fight", variant: "ambush", job: "hook", name: "Bandits at the shop" });
    expect(s.fields?.foes).toContain("Bandit");
    expect(startFromStarter("nope")).toBeUndefined();
  });
});

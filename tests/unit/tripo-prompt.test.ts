import { describe, expect, it } from "vitest";
import { TRIPO_PRESETS, TRIPO_PROMPT_MAX, tripoPrompt } from "@/features/models3d/tripo-prompt";

const orrin = {
  oneline: "A weathered smuggler captain with a lopsided grin",
  ancestry: "Human, about 55, medium build",
  face: "Crooked nose, crow's feet, grey stubble",
  hair: "Salt-and-pepper, tied back with tarred cord",
  outfit: "Linen shirt, sleeves rolled\nOxblood leather waistcoat",
  weapons: "Cutlass, left hip",
  must: "- Open brass compass in his right hand",
  colors: "#5a1f1a coat\n#8a8f94 sea grey",
  avoid: "No hat\nNothing shiny",
  pose: "Thumb in belt",
};

describe("tripoPrompt", () => {
  it("writes a character prompt from the answers", () => {
    const { prompt, negative } = tripoPrompt({ kind: "character", answers: orrin });
    expect(prompt.startsWith("A full-body 3D character, standing in a relaxed A-pose.")).toBe(true);
    expect(prompt).toContain("A weathered smuggler captain");
    expect(prompt).toContain("Wearing Linen shirt, sleeves rolled, Oxblood leather waistcoat.");
    expect(prompt).toContain("Open brass compass in his right hand.");
    expect(prompt).toContain("Colours: coat, sea grey.");
    expect(prompt).not.toMatch(/#[0-9a-f]{6}/i);
    // A-pose for characters: the posed answer is left for Blender.
    expect(prompt).not.toContain("Thumb in belt");
    expect(prompt.endsWith("plain background.")).toBe(true);
    expect(negative).toBe("No hat, Nothing shiny");
  });

  it("keeps hidden details out unless the DM opts in", () => {
    const hidden = "The compass points to the drowned bell";
    expect(tripoPrompt({ kind: "artifact", answers: { oneline: "A compass" }, hidden }).prompt).not.toContain("drowned bell");
    expect(tripoPrompt({ kind: "artifact", answers: { oneline: "A compass" }, hidden, includeHidden: true }).prompt).toContain("The compass points to the drowned bell.");
  });

  it("stays under Tripo's limit and keeps the style line", () => {
    const long = Object.fromEntries(["oneline", "shape", "face", "outfit", "weapons", "must", "materials", "wear"].map((k) => [k, "detail ".repeat(60)]));
    const { prompt } = tripoPrompt({ kind: "character", answers: long });
    expect(prompt.length).toBeLessThanOrEqual(TRIPO_PROMPT_MAX);
    expect(prompt.endsWith("plain background.")).toBe(true);
  });

  it("uses the building opener and the pose line for objects", () => {
    const { prompt } = tripoPrompt({ kind: "building", answers: { style: "Weathered coastal stonework", roof: "slate", pose: "Lamp lit" } });
    expect(prompt).toContain("A complete 3D building");
    expect(prompt).toContain("Roof: slate.");
    expect(prompt).toContain("Lamp lit.");
  });

  it("prices presets from Tripo's credit rules", () => {
    expect(TRIPO_PRESETS.draft.credits).toBe(25);
    expect(TRIPO_PRESETS.good.credits).toBe(30 + 10 + 5);
    expect(TRIPO_PRESETS.best.credits).toBe(30 + 10 + 10 + 5 + 15);
  });
});

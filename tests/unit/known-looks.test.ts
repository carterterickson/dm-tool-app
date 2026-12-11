import { describe, expect, it } from "vitest";
import { knownLooks, knownLookSentences, lookNames } from "@/features/models3d/known-looks";
import { lookSentencesFor, picturePrompt, tripoPrompt } from "@/features/models3d/tripo-prompt";
import { picturePrompt as aiPicturePrompt } from "@/features/ai/config";

describe("known looks (review #553)", () => {
  it("gives a tiefling red skin, horns and a tail without the DM typing them", () => {
    const [t] = knownLooks("Tiefling");
    expect(t.name).toBe("Tiefling");
    expect(t.traits.join(" ")).toMatch(/red skin/);
    expect(t.traits.join(" ")).toMatch(/horns/);
    expect(t.traits.join(" ")).toMatch(/tail/);
  });

  it("lets the DM's own words win for that part", () => {
    const [t] = knownLooks("Tiefling", "Tiefling with blue skin. Must not: no tail");
    expect(t.traits.join(" ")).not.toMatch(/red skin/);
    expect(t.traits.join(" ")).not.toMatch(/tail/);
    expect(t.traits.join(" ")).toMatch(/horns/);
  });

  it("a longer name hides a shorter one", () => {
    expect(lookNames("A sea elf diver").map((l) => l.name)).toEqual(["Sea elf"]);
    expect(lookNames("a red dragon").map((l) => l.name)).toEqual(["Red dragon"]);
    expect(lookNames("Half-orc fighter").map((l) => l.name)).toEqual(["Half-orc"]);
    expect(lookNames("dragonborn paladin").map((l) => l.name)).toEqual(["Dragonborn"]);
  });

  it("matches whole words only", () => {
    expect(lookNames("He keeps to himself, an orchard farmer")).toEqual([]);
  });

  it("goes into the 3D and picture prompts for a character", () => {
    const a = { oneline: "Seraphine Vold, a warlock", ancestry: "Tiefling" };
    expect(tripoPrompt({ kind: "character", answers: a }).prompt).toMatch(/Tiefling look: red skin/);
    expect(picturePrompt({ kind: "character", answers: a })).toMatch(/long thin tail/);
    expect(lookSentencesFor("artifact", { oneline: "A dragon-headed tiefling's dagger" })).toEqual([]);
  });

  it("goes into an AI portrait from a few words", () => {
    expect(aiPicturePrompt("a tiefling warlock", "portrait")).toMatch(/red skin/);
    expect(aiPicturePrompt("a tiefling tavern", "scene")).not.toMatch(/red skin/);
    expect(knownLookSentences("an owlbear")[0]).toMatch(/^Owlbear look:/);
  });
});

describe("known looks: filled fields cover their part (Codex on #582)", () => {
  it("a Hair field without the word hair still replaces the usual hair", async () => {
    const { lookSentencesFor } = await import("@/features/models3d/tripo-prompt");
    const s = lookSentencesFor("character", { ancestry: "Drow", hair: "Long black braid" }).join(" ");
    expect(s).toMatch(/dark grey/);
    expect(s).not.toMatch(/white or silver/);
  });
});

describe("Codex on #582 (second pass)", () => {
  it("a giant rat is not a Giant", () => {
    expect(tripoPrompt({ kind: "creature", answers: { oneline: "A giant rat", size_cat: "Small" } }).prompt).not.toMatch(/Giant look/);
  });
  it("the DM's details fit before the usual look", () => {
    const long = "x".repeat(150);
    const a = { oneline: "Seraphine, a warlock", ancestry: "Tiefling", outfit: long, weapons: long, signature: long, must: "The brass compass on her belt" };
    const p = tripoPrompt({ kind: "character", answers: a, looks: ["Tiefling look: " + "y".repeat(400) + "."] }).prompt;
    expect(p).toContain("The brass compass on her belt");
    expect(p).not.toContain("yyyy");
    expect(p).not.toContain("\u0001");
  });
});

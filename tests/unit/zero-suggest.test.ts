import { describe, expect, it } from "vitest";
import { zeroNeeds, zeroPrompt } from "@/features/ai/zero-suggest-kinds";

// Carter's note #226: AI help at session zero builds on what the table already made.
describe("session zero AI help", () => {
  const fields = { genre_favorites: "Jo · The Witcher · hard choices", genre: "A drowning port where debts come due", conflicts: "Guild vs council" };
  it("puts the favorites, genre, cast and existing conflicts in the prompt", () => {
    const p = zeroPrompt({ kind: "conflicts", fields, cast: [{ type: "faction", name: "The Tide Guild", summary: "Owns the docks" }] });
    expect(p).toContain("The Witcher");
    expect(p).toContain("Genre statement: A drowning port");
    expect(p).toContain("- faction: The Tide Guild, Owns the docks");
    expect(p).toContain("Conflicts already listed:\n- Guild vs council");
    expect(p).toContain("Give 3 clearly different options, each a conflict");
  });
  it("builds on a half-made NPC and avoids earlier options", () => {
    const p = zeroPrompt({ kind: "npc", fields: {}, cast: [], draft: { name: "Mother Brine", facts: "" }, previous: ["Teo"] });
    expect(p).toContain("build on it: Mother Brine");
    expect(p).toContain("#1 Teo");
  });
  it("asks for favorites before a genre statement", () => {
    expect(zeroNeeds("genre", {})).toMatch(/favorite stories/);
    expect(zeroNeeds("genre", fields)).toBeNull();
    expect(zeroNeeds("conflicts", {})).toMatch(/genre statement/);
  });
});

describe("session zero list entry (review #239)", async () => {
  const { withLine, withoutLine } = await import("@/features/zero/list-entry");
  it("adds a line once and removes it", () => {
    expect(withLine("a\nb", " c ")).toBe("a\nb\nc");
    expect(withLine("a\nb", "a")).toBe("a\nb");
    expect(withoutLine("a\nb\nc", "b")).toBe("a\nc");
  });
  it("asks for a genre statement before working names", async () => {
    const { zeroNeeds } = await import("@/features/ai/zero-suggest-kinds");
    expect(zeroNeeds("name", {})).toMatch(/genre statement/);
  });
});

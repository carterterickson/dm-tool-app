import { describe, expect, it } from "vitest";
import { appendIdea, ideaToPrepLine } from "@/features/lore/triage";

describe("inbox triage", () => {
  it("appends an idea to existing notes with a dated label", () => {
    expect(appendIdea("Old notes.\n", "  The mayor owes the guild.  ", "2026-12-02")).toBe(
      "Old notes.\n\n**From the inbox (2026-12-02):**\nThe mayor owes the guild.",
    );
  });
  it("starts empty notes with the idea", () => {
    expect(appendIdea("  ", "A twist", "2026-12-02")).toBe("**From the inbox (2026-12-02):**\nA twist");
  });
  it("turns a multi-line idea into one prep line", () => {
    expect(ideaToPrepLine("Ambush at the ford\n\n  bandits wear guild colors ")).toBe("Ambush at the ford · bandits wear guild colors");
  });
});

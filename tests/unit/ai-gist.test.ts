import { describe, expect, it } from "vitest";
import { gist, hasMore } from "@/features/ai/gist";

describe("gist", () => {
  it("keeps the first sentence", () => {
    expect(gist("The Tide Guild wants her ship. They bribed the harbor watch and hold her brother.")).toBe("The Tide Guild wants her ship.");
  });
  it("keeps the first line", () => {
    expect(gist("Old Pell owes the guild\nHe ferries smugglers at night")).toBe("Old Pell owes the guild");
  });
  it("doesn't stop at an abbreviation", () => {
    expect(gist("St. Aldric's bell rings at midnight. Nobody pulls the rope.")).toBe("St. Aldric's bell rings at midnight.");
  });
  it("cuts a long sentence at a word", () => {
    const g = gist("word ".repeat(60), 40);
    expect(g.length).toBeLessThanOrEqual(40);
    expect(g.endsWith("…")).toBe(true);
    expect(g).not.toMatch(/wor…$/);
  });
  it("knows when there's more", () => {
    expect(hasMore("One sentence.")).toBe(false);
    expect(hasMore("One. Two.")).toBe(true);
    expect(hasMore("")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { blockMissing } from "@/features/blocks/catalog";

describe("a block needs some detail before it saves (#450)", () => {
  it("says what's missing", () => {
    expect(blockMissing("", 0)).toBe("Add a name and 2 more answers to save.");
    expect(blockMissing("Grill the lamplighter", 1)).toBe("Add 1 more answer to save.");
    expect(blockMissing("", 3)).toBe("Add a name to save.");
    expect(blockMissing("Grill the lamplighter", 2)).toBe("");
  });
});

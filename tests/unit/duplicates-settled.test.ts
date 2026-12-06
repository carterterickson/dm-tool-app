import { describe, expect, it } from "vitest";
import { pairKey, withoutSettled } from "@/features/lore/duplicates";
describe("settled duplicate pairs", () => {
  it("hides a pair either way round", () => {
    const pairs = [
      { a: { id: "b" }, b: { id: "a" } },
      { a: { id: "c" }, b: { id: "d" } },
    ];
    expect(pairKey("b", "a")).toBe(pairKey("a", "b"));
    expect(withoutSettled(pairs, new Set([pairKey("a", "b")]))).toEqual([pairs[1]]);
  });
});

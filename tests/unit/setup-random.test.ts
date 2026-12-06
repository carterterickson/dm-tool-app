import { describe, expect, it } from "vitest";
import { randomName, randomPitch } from "@/features/setup/random";
import { emptyDraft, readDraft, STEPS } from "@/features/setup/wizard";

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe("setup random helpers (#232)", () => {
  it("makes a one-sentence pitch", () => {
    const p = randomPitch(seq(0, 0, 0));
    expect(p).toBe("Smugglers in a drowning port city uncover who is selling the tides.");
    for (let i = 0; i < 20; i++) expect(randomPitch()).toMatch(/^[A-Z].+\.$/);
  });
  it("makes a short title, using a pitch word when it fits", () => {
    // 0.1 < 0.7 takes the pitch noun; then form 0 "The {Adj} {Noun}".
    expect(randomName("A dying lantern on the coast", seq(0.1, 0, 0, 0))).toBe("The Drowned Lantern");
    for (let i = 0; i < 20; i++) {
      const n = randomName();
      expect(n.split(" ").length).toBeLessThanOrEqual(6);
      expect(n.length).toBeLessThanOrEqual(120);
    }
  });
});

describe("name step", () => {
  it("comes after the pitch and threats, before session zero", () => {
    const keys = STEPS.map((s) => s.key);
    expect(keys.indexOf("name")).toBeGreaterThan(keys.indexOf("fronts"));
    expect(keys.indexOf("name")).toBeLessThan(keys.indexOf("zero"));
  });
  it("keeps the drafted name", () => {
    expect(emptyDraft().name).toBe("");
    expect(readDraft({ name: "The Sunken Crown" }).name).toBe("The Sunken Crown");
    expect(readDraft({ name: "x".repeat(300) }).name).toHaveLength(120);
  });
});

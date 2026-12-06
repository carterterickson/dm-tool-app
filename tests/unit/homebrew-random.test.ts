import { describe, expect, it } from "vitest";
import { randomFrom, randomName } from "@/features/compendium/homebrew-random";
import { WEAPONS } from "@/features/compendium/homebrew";

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe("homebrew random ideas", () => {
  it("makes monster, spell and item names", () => {
    expect(randomName("creature", seq(0.1, 0, 0))).toBe("Bog Wight");
    expect(randomName("spell", seq(0.1, 0, 0))).toBe("Brine Lash");
    expect(randomName("magic_item", seq(0, 0, 0), "Weapon")).toBe("Tidecaller's Blade");
    expect(randomName("magic_item", seq(0, 0.9, 0))).toBe("Shell of Embers");
  });
  it("never returns undefined, even at the top of the range", () => {
    for (const k of ["creature", "spell", "magic_item"] as const) expect(randomName(k, () => 0.9999)).toMatch(/\S/);
    expect(WEAPONS).toContain(randomFrom(WEAPONS, () => 0.9999));
  });
});

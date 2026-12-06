import { describe as group, expect, it } from "vitest";
import { DiceError, describe, isFormula, roll, scripted, seeded } from "@/lib/dice";

group("dice engine", () => {
  it("adds dice and constants", () => {
    const r = roll("2d6+3", scripted([4, 5], 6));
    expect(r.total).toBe(12);
    expect(describe(r)).toBe("[4, 5] + 3 = 12");
  });

  it("handles subtraction and multiple groups", () => {
    const r = roll("1d8 + 1d6 - 2", scripted([8, 1], 8));
    // scripted maps faces for d8; the d6 term reuses the same rng (face 1 -> 1)
    expect(r.terms).toHaveLength(3);
    expect(r.total).toBe(r.terms[0].kind === "dice" ? r.terms[0].total + (r.terms[1] as { total: number }).total - 2 : NaN);
  });

  it("keeps highest for advantage", () => {
    const r = roll("1d20 adv +5", scripted([4, 17], 20));
    expect(r.formula).toBe("2d20kh1+5");
    expect(r.total).toBe(22);
  });

  it("keeps lowest for disadvantage, bare 'dis' means a d20", () => {
    const r = roll("dis", scripted([4, 17], 20));
    expect(r.formula).toBe("2d20kl1");
    expect(r.total).toBe(4);
  });

  it("drops lowest (4d6dl1 ability scores)", () => {
    const r = roll("4d6dl1", scripted([1, 6, 3, 5], 6));
    expect(r.total).toBe(14);
  });

  it("flags natural 20 and 1 on a single d20", () => {
    expect(roll("d20+3", scripted([20], 20)).natural).toBe(20);
    expect(roll("d20", scripted([1], 20)).natural).toBe(1);
    expect(roll("d20", scripted([7], 20)).natural).toBeUndefined();
  });

  it("explodes on max", () => {
    const r = roll("1d6!", scripted([6, 6, 2], 6));
    expect(r.total).toBe(14);
  });

  it("rerolls once below a value", () => {
    const r = roll("1d6r<2", scripted([1, 1], 6));
    // rerolled once only, keeps the second 1
    expect(r.total).toBe(1);
    const t = r.terms[0];
    expect(t.kind === "dice" && t.rolls[0].rerolledFrom).toBe(1);
  });

  it("reads d% as d100", () => {
    expect(roll("d%", scripted([100], 100)).total).toBe(100);
  });

  it("rejects junk and limits", () => {
    expect(() => roll("")).toThrow(DiceError);
    expect(() => roll("2d")).toThrow(DiceError);
    expect(() => roll("hello")).toThrow(DiceError);
    expect(() => roll("1000d6")).toThrow(DiceError);
    expect(() => roll("1d6 2")).toThrow(DiceError);
    expect(() => roll("3d6kh4")).toThrow(DiceError);
    expect(isFormula("2d8+4")).toBe(true);
    expect(isFormula("-14")).toBe(true);
    expect(isFormula("goblin")).toBe(false);
  });

  it("stays within range over many seeded rolls", () => {
    const rng = seeded(42);
    for (let i = 0; i < 2000; i++) {
      const t = roll("3d8+2", rng).total;
      expect(t).toBeGreaterThanOrEqual(5);
      expect(t).toBeLessThanOrEqual(26);
    }
  });
});

import { describe, expect, it } from "vitest";
import { formatSaves, parseSaves, signedBonus } from "@/features/players/aids";

describe("save bonuses per ability (#476)", () => {
  it("splits the old one-line text into six boxes", () => {
    expect(parseSaves("Str +5, Con +4")).toEqual({ bonus: { str: "+5", con: "+4" }, rest: "" });
    expect(parseSaves("Strength 5 Dexterity −1; WIS +2")).toEqual({ bonus: { str: "+5", dex: "-1", wis: "+2" }, rest: "" });
    expect(parseSaves("")).toEqual({ bonus: {}, rest: "" });
  });

  it("keeps words that aren't a bonus so nothing is lost", () => {
    expect(parseSaves("Dex +3, adv. vs poison")).toEqual({ bonus: { dex: "+3" }, rest: "adv. vs poison" });
  });

  it("writes the boxes back as the line other screens read, in STR to CHA order", () => {
    expect(formatSaves({ cha: "1", str: "+5", dex: "", con: "-1" })).toBe("Str +5, Con -1, Cha +1");
    expect(formatSaves({ wis: "x" })).toBe("");
    expect(formatSaves({ dex: "3" }, "adv. vs poison")).toBe("Dex +3, adv. vs poison");
  });

  it("round-trips", () => {
    const { bonus, rest } = parseSaves("Str +5, Dex +2, Con +4, Int -1, Wis +0, Cha +3");
    expect(formatSaves(bonus, rest)).toBe("Str +5, Dex +2, Con +4, Int -1, Wis +0, Cha +3");
  });

  it("cleans one bonus", () => {
    expect(signedBonus("7")).toBe("+7");
    expect(signedBonus("+ 2")).toBe("+2");
    expect(signedBonus("−3")).toBe("-3");
    expect(signedBonus("abc")).toBe("");
    expect(signedBonus("123")).toBe("");
  });
});

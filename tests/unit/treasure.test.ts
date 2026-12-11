import { describe, expect, it } from "vitest";
import { BUILT_IN_TABLES } from "@/features/tables/builtins";
import { NO_PICKS } from "@/features/tables/random";
import { cleanTreasureOptions, coinLine, DEFAULT_TREASURE, drawTreasure, MAGIC_ITEMS, type TreasureOptions } from "@/features/tables/treasure";
import { treasureTrinket } from "@/features/tables/treasure-store";

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const opts = (o: Partial<TreasureOptions>): TreasureOptions => ({ ...DEFAULT_TREASURE, ...o });

describe("treasure options (review #548)", () => {
  it("a dragon's hoard at CR 17+ is worth a fortune and holds very rare or legendary magic", () => {
    const o = opts({ size: "hoard", tier: "17+", source: "A dragon's lair" });
    for (let s = 1; s < 30; s++) {
      const r = drawTreasure(o, seeded(s), NO_PICKS, treasureTrinket(o, BUILT_IN_TABLES));
      expect(r.valueGp).toBeGreaterThan(50000);
      const magic = r.lines.filter((l) => l.kind === "magic");
      expect(magic.length).toBeGreaterThanOrEqual(3);
      expect(magic.every((l) => /\((rare|very rare|legendary)\)$/.test(l.text))).toBe(true);
      expect(r.lines.some((l) => l.kind === "trinkets")).toBe(true);
    }
  });

  it("a bandit's pockets at CR 0-4 stay small", () => {
    const o = opts({ size: "pockets", tier: "0-4", source: "A thief or bandit" });
    for (let s = 1; s < 30; s++) {
      const r = drawTreasure(o, seeded(s), NO_PICKS, treasureTrinket(o, BUILT_IN_TABLES));
      expect(r.valueGp).toBeLessThan(200);
      expect(r.lines.filter((l) => l.kind === "magic").every((l) => /\((common|uncommon|rare)\)$/.test(l.text))).toBe(true);
    }
  });

  it("only the kinds ticked come up", () => {
    const o = opts({ size: "hoard", tier: "5-10", include: { coins: false, gems: false, art: false, magic: true, trinkets: false } });
    const r = drawTreasure(o, seeded(3), NO_PICKS, treasureTrinket(o, BUILT_IN_TABLES));
    expect(r.lines.length).toBeGreaterThan(0);
    expect(r.lines.every((l) => l.kind === "magic")).toBe(true);
  });

  it("a theme picks magic items of that theme", () => {
    const o = opts({ size: "hoard", tier: "11-16", theme: "armaments", include: { coins: false, gems: false, art: false, magic: true, trinkets: false } });
    const armaments = new Set(Object.values(MAGIC_ITEMS).flat().filter((i) => i.theme === "armaments").map((i) => i.name));
    const r = drawTreasure(o, seeded(9), NO_PICKS, treasureTrinket(o, BUILT_IN_TABLES));
    for (const l of r.lines) expect(armaments.has(l.text.replace(/ \([a-z ]+\)$/, ""))).toBe(true);
  });

  it("magic items don't repeat this session", () => {
    const o = opts({ size: "hoard", tier: "17+", include: { coins: false, gems: false, art: false, magic: true, trinkets: false } });
    let picks = NO_PICKS;
    const seen: string[] = [];
    for (let s = 1; s < 5; s++) {
      const r = drawTreasure(o, seeded(s), picks, treasureTrinket(o, BUILT_IN_TABLES));
      picks = r.picks;
      seen.push(...r.lines.map((l) => l.text));
    }
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("coins read like coins and saved options are cleaned", () => {
    expect(coinLine(5, () => 0)).toMatch(/^5 gp, \d+ sp$/);
    expect(coinLine(250, () => 0)).toBe("200 gp, 500 sp");
    expect(coinLine(100000, () => 0)).toBe("60,000 gp, 4,000 pp");
    expect(cleanTreasureOptions({ size: "huge", tier: "17+", include: { gems: false } })).toMatchObject({ size: "pockets", tier: "17+", include: { gems: false, coins: true } });
  });
});

describe("treasure: Codex on #582", () => {
  it("odds and ends skip the kinds left out", async () => {
    const { trinketRows } = await import("@/features/tables/treasure-store");
    const rows = "A silk-wrapped spell scroll\n4d10 gp in old coins from a fallen kingdom\nA pearl the size of a thumb (100 gp)\nA saddle made for something with wings";
    const o = opts({ include: { coins: false, gems: false, art: true, magic: false, trinkets: true } });
    expect(trinketRows(rows, o)).toBe("A saddle made for something with wings");
    expect(trinketRows(rows, DEFAULT_TREASURE)).toBe(rows);
  });

});

import { describe, expect, it } from "vitest";
import { scripted, seeded } from "@/lib/dice";
import { BUILT_IN_TABLES } from "@/features/tables/builtins";
import { findTable, fromPaste, nameFromResult, odds, parseEntries, pushHistory, rollOn, tablesFor, type RandomTable } from "@/features/tables/random";

const T = (name: string, rows: string, extra: Partial<RandomTable> = {}): RandomTable => ({ id: name, name, rows, ...extra });

describe("parseEntries", () => {
  it("reads weights and gives odds", () => {
    const p = parseEntries("3x Fog\nRain\n- Snow");
    expect(p.mode).toBe("weighted");
    expect(p.entries.map((e) => [e.result, e.weight, e.min, e.max])).toEqual([
      ["Fog", 3, 1, 3],
      ["Rain", 1, 4, 4],
      ["Snow", 1, 5, 5],
    ]);
    expect(odds(p)).toEqual([60, 20, 20]);
  });
  it("switches to ranges when any line has one", () => {
    const p = parseEntries("01-30 | Copper\n31-00 | Silver");
    expect(p.mode).toBe("ranged");
    expect(p.entries[1]).toMatchObject({ min: 31, max: 100, weight: 70 });
  });
});

describe("rollOn", () => {
  it("follows nested tables and rolls inline dice", () => {
    const tables = [T("Encounter", "{{table:Who}} with 1d4 friends"), T("Who", "A miller")];
    const out = rollOn(tables[0], tables, scripted([3], 4));
    expect(out.text).toBe("A miller with 3 friends");
    expect(out.steps.map((s) => [s.table, s.depth])).toEqual([
      ["Encounter", 0],
      ["Who", 1],
    ]);
  });
  it("weights land where they should", () => {
    const t = T("W", "3x Fog\nRain");
    const counts = { Fog: 0, Rain: 0 } as Record<string, number>;
    const rng = seeded(42);
    for (let i = 0; i < 4000; i++) counts[rollOn(t, [t], rng).text]++;
    expect(counts.Fog / 4000).toBeGreaterThan(0.7);
    expect(counts.Fog / 4000).toBeLessThan(0.8);
  });
  it("stops loops and names missing tables", () => {
    const a = T("A", "{{table:B}}");
    const b = T("B", "{{table:A}} and {{table:Nope}}");
    const out = rollOn(a, [a, b], seeded(1));
    expect(out.text).toBe("[loop: A] and [no table “Nope”]");
  });
  it("uses the table's die for ranged rows", () => {
    const t = T("Loot", "1-10 | Low\n11-20 | High", { die: "d20" });
    expect(rollOn(t, [t], scripted([15], 20)).text).toBe("High");
  });
  it("every built-in rolls without a missing or looping table", () => {
    const rng = seeded(7);
    for (const t of BUILT_IN_TABLES) {
      for (let i = 0; i < 30; i++) {
        const out = rollOn(t, BUILT_IN_TABLES, rng);
        expect(out.text).not.toMatch(/\[no table|\[loop|\{\{|no entry/);
      }
    }
  });
});

describe("scope", () => {
  const world = T("Names", "Bob", { id: "w" });
  const local = T("Names", "Maren", { id: "c", where: "culture-1" });
  const builtIn = { ...BUILT_IN_TABLES[0] };
  const all = [world, local, builtIn];
  it("prefers the scope's table, then the world's, then built-in", () => {
    expect(findTable("names", all, "culture-1")?.id).toBe("c");
    expect(findTable("Names", all)?.id).toBe("w");
    expect(findTable("Names", [builtIn, local])?.builtIn).toBe(true);
  });
  it("nested rolls pick the scoped table", () => {
    const enc = T("Enc", "{{table:Names}}");
    expect(rollOn(enc, [enc, ...all], seeded(1), "culture-1").text).toBe("Maren");
    expect(rollOn(enc, [enc, ...all], seeded(1)).text).toBe("Bob");
  });
  it("shows one table per name and hides helpers and other scopes", () => {
    const list = tablesFor([...all, ...BUILT_IN_TABLES]);
    expect(list.filter((t) => t.name === "Names").map((t) => t.id)).toEqual(["w"]);
    expect(list.some((t) => t.name === "First names")).toBe(false);
    expect(tablesFor(all, "culture-1").filter((t) => t.name === "Names").map((t) => t.id)).toEqual(["c"]);
  });
  it("has all eight starter tables", () => {
    expect(tablesFor(BUILT_IN_TABLES).map((t) => t.name)).toEqual(["Names", "Taverns", "Shops", "Quirks", "Rumors", "Weather", "Complications", "Treasure"]);
  });
});

describe("paste, history, save", () => {
  it("cleans a pasted list and turns repeats into weights", () => {
    expect(fromPaste("1. Fog\n2) Rain\n\n- fog\n• Snow\n1-4 | Hail")).toBe("2x Fog\nRain\nSnow\n1-4 | Hail");
  });
  it("keeps the newest 25 rolls", () => {
    let h: { id: string; table: string; text: string; at: number }[] = [];
    for (let i = 0; i < 30; i++) h = pushHistory(h, { id: String(i), table: "T", text: "x", at: i });
    expect(h).toHaveLength(25);
    expect(h[0].id).toBe("29");
  });
  it("names a saved result from its first clause", () => {
    expect(nameFromResult("Ysolde Varn, a net-mender, wants news")).toBe("Ysolde Varn");
    expect(nameFromResult("The tide bell rings out of turn.")).toBe("The tide bell rings out of turn");
  });
});

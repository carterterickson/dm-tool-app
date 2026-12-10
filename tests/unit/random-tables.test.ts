import { describe, expect, it } from "vitest";
import { scripted, seeded } from "@/lib/dice";
import { BUILT_IN_TABLES, TREASURE_SOURCES, treasureTableFor } from "@/features/tables/builtins";
import { findTable, fromPaste, nameFromResult, nearSame, NO_PICKS, resultCount, odds, parseEntries, pushHistory, rollOn, tablesFor, type RandomTable, type SessionPicks } from "@/features/tables/random";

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
  it("ranged rows keep their odds without a die", () => {
    const t = T("Loot", "1-15 | Low\n16-20 | High", { die: "d20" });
    const rng = seeded(3);
    let low = 0;
    for (let i = 0; i < 4000; i++) if (rollOn(t, [t], rng).text === "Low") low++;
    expect(low / 4000).toBeGreaterThan(0.7);
    expect(low / 4000).toBeLessThan(0.8);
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

describe("no repeats in a session (review #511)", () => {
  it("never draws the same entry until the list runs out, then starts over", () => {
    const t = T("Five", "One\nTwo\nThree\nFour\nFive");
    let picks: SessionPicks = NO_PICKS;
    const rng = seeded(9);
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      const out = rollOn(t, [t], rng, undefined, picks);
      picks = out.picks;
      seen.push(out.text);
    }
    expect(new Set(seen).size).toBe(5);
    const sixth = rollOn(t, [t], rng, undefined, picks);
    expect(sixth.text).not.toBe(seen[4]);
    expect(sixth.picks.used.five).toEqual([sixth.text]);
  });
  it("50 built-in names in a row are all different and none is a near copy", () => {
    const names = BUILT_IN_TABLES.find((t) => t.name === "Names")!;
    let picks: SessionPicks = NO_PICKS;
    const rng = seeded(4);
    const out: string[] = [];
    for (let i = 0; i < 50; i++) {
      const r = rollOn(names, BUILT_IN_TABLES, rng, undefined, picks);
      picks = r.picks;
      out.push(r.text);
    }
    for (let i = 0; i < out.length; i++) for (let j = 0; j < i; j++) expect(nearSame(out[i], out[j]), `${out[i]} / ${out[j]}`).toBe(false);
  });
  it("40 rumors in a row never repeat", () => {
    const rumors = BUILT_IN_TABLES.find((t) => t.name === "Rumors")!;
    let picks: SessionPicks = NO_PICKS;
    const rng = seeded(2);
    const firsts = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const r = rollOn(rumors, BUILT_IN_TABLES, rng, undefined, picks);
      picks = r.picks;
      firsts.add(r.picks.used.rumors.at(-1)!);
    }
    expect(firsts.size).toBe(40);
  });
  it("a table whose rows all read the same keeps drawing", () => {
    const t = T("Fog", "1-10 | Fog\n11-20 | Fog");
    let picks: SessionPicks = NO_PICKS;
    for (let i = 0; i < 3; i++) {
      const r = rollOn(t, [t], seeded(i + 1), undefined, picks);
      picks = r.picks;
      expect(r.text).toBe("Fog");
    }
  });
  it("a table named like an object property works (Codex on #537)", () => {
    const t = T("constructor", "One\nTwo");
    const tos = T("toString", "Three\nFour");
    let picks: SessionPicks = NO_PICKS;
    const a = rollOn(t, [t, tos], seeded(1), undefined, picks);
    picks = a.picks;
    const b = rollOn(t, [t, tos], seeded(2), undefined, picks);
    expect(new Set([a.text, b.text])).toEqual(new Set(["One", "Two"]));
    expect(rollOn(tos, [t, tos], seeded(3), undefined, b.picks).text).toMatch(/Three|Four/);
  });
  it("a pattern table with a heavy row still gets to its other row (Codex on #537)", () => {
    const helper = T("Helper", "Foo");
    const t = T("Colors", "99x {{table:Helper}} red\n{{table:Helper}} blue");
    let picks: SessionPicks = NO_PICKS;
    const out: string[] = [];
    for (let i = 0; i < 2; i++) {
      const r = rollOn(t, [t, helper], seeded(10 + i), undefined, picks);
      picks = r.picks;
      out.push(r.text);
    }
    expect(new Set(out)).toEqual(new Set(["Foo red", "Foo blue"]));
  });
  it("treasure fits where it's found (review #541)", () => {
    for (const src of TREASURE_SOURCES) {
      const t = BUILT_IN_TABLES.find((x) => x.name === treasureTableFor(src));
      expect(t, src).toBeTruthy();
      expect(parseEntries(t!.rows).entries.length, src).toBeGreaterThanOrEqual(14);
      expect(t!.helper).toBe(true);
    }
    expect(parseEntries(BUILT_IN_TABLES.find((x) => x.name === "Weather")!.rows).entries.length).toBeGreaterThanOrEqual(40);
    expect(parseEntries(BUILT_IN_TABLES.find((x) => x.name === "Treasure")!.rows).entries.length).toBeGreaterThanOrEqual(25);
  });
  it("counts every mix a pattern table can make", () => {
    const names = BUILT_IN_TABLES.find((t) => t.name === "Names")!;
    expect(resultCount(names, BUILT_IN_TABLES)).toBe(120 * 100 + 120 * 30);
    const t = T("Plain", "A\nB");
    expect(resultCount(t, [t])).toBe(2);
  });
  it("spots near copies", () => {
    expect(nearSame("Adra Barrow", "Adra Barrow of the Fens")).toBe(true);
    expect(nearSame("The Tipsy Badger", "the tipsy badger.")).toBe(true);
    expect(nearSame("Hail for 2 hours", "Hail for 4 hours")).toBe(true);
    expect(nearSame("Adra Barrow", "Adra Candlewick")).toBe(false);
    expect(nearSame("The Tipsy Badger", "The Gilded Badger")).toBe(false);
  });
  it("built-in lists are long and have no duplicates", () => {
    for (const t of BUILT_IN_TABLES) {
      const rows = parseEntries(t.rows).entries.map((e) => e.result);
      expect(new Set(rows).size, t.name).toBe(rows.length);
    }
    const len = (n: string) => parseEntries(BUILT_IN_TABLES.find((t) => t.name === n)!.rows).entries.length;
    expect(len("First names")).toBeGreaterThanOrEqual(100);
    expect(len("Family names")).toBeGreaterThanOrEqual(100);
    expect(len("Quirks")).toBeGreaterThanOrEqual(60);
  });
});

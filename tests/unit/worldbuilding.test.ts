import { describe, expect, it } from "vitest";
import { TYPES, typeDef, LORE_TYPES, STORY_TYPES, splitFields } from "@/features/lore/registry";
import { seeded } from "@/lib/dice";
import { buildModel, cultureNames, generate, generateNames, parseList, parsePairs } from "@/features/worldbuilding/names";
import {
  adjustedPrice, convert, DEFAULT_CURRENCY, formatPrice, parseCurrency, parseInventory, parsePrice,
  parseTable, rollInline, rollTable, tableDie, treasury,
} from "@/features/worldbuilding/economy";
import { cosmosLayout, mentionEdges, pantheon, relationTone, type GraphRow } from "@/features/worldbuilding/graph";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const m = (n: number, name: string) => `@[${name}](${id(n)})`;

describe("registry", () => {
  it("adds the M6 types once, before the inbox", () => {
    const keys = TYPES.map((t) => t.key);
    for (const k of ["culture", "language", "church", "magic", "house_rule", "setting", "shop", "treasure_table", "loot", "plane", "mood"]) {
      expect(keys.filter((x) => x === k)).toHaveLength(1);
    }
    expect(keys.at(-1)).toBe("inbox");
    expect(LORE_TYPES.some((t) => t.key === "shop")).toBe(true);
    expect(STORY_TYPES.some((t) => t.key === "loot")).toBe(true);
  });

  it("extends deities, NPCs and places without moving DM-only fields up", () => {
    const deity = typeDef("deity").fields.map((f) => f.key);
    expect(deity).toEqual(expect.arrayContaining(["domains", "dogma", "relations", "plane", "truth"]));
    expect(deity.at(-1)).toBe("truth");
    expect(typeDef("npc").fields.some((f) => f.key === "culture")).toBe(true);
    expect(typeDef("npc").fields.at(-1)?.key).toBe("secret");
  });

  it("keeps DM-only fields of new types out of the player-safe row", () => {
    const { open, dm } = splitFields("shop", { inventory: "Rope | 1 gp", fence: "Yes, at half price" });
    expect(open).toEqual({ inventory: "Rope | 1 gp" });
    expect(dm).toEqual({ fence: "Yes, at half price" });
  });
});

describe("names", () => {
  const samples = parseList("Aldric, Brannoc\nCedric; Dorric, Edric, Faldric, Garric, Haldric, aldric");
  it("parses unique names from mixed separators", () => {
    expect(samples).toHaveLength(8);
  });
  it("generates fresh names that sound like the samples", () => {
    const model = buildModel(samples);
    const rng = seeded(7);
    const names = Array.from({ length: 20 }, () => generate(model, rng)).filter(Boolean) as string[];
    expect(names.length).toBeGreaterThan(10);
    for (const n of names) {
      expect(samples.map((s) => s.toLowerCase())).not.toContain(n.toLowerCase());
      expect(n[0]).toBe(n[0].toUpperCase());
      expect(n.length).toBeLessThanOrEqual(model.maxLen + 1);
      expect(n).not.toMatch(/(.)\1\1/i);
    }
  });
  it("is deterministic with a seed and falls back to syllables with few samples", () => {
    const names = cultureNames({ given_names: "Ysolde, Ysra, Yvaine, Ylsa", family_names: "Varn" });
    const a = generateNames(names, "person", 5, seeded(1));
    const b = generateNames(names, "person", 5, seeded(1));
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    for (const n of a) expect(n.endsWith(" Varn")).toBe(true);
    expect(generateNames(cultureNames({}), "place", 3, seeded(2))).toHaveLength(3);
  });
  it("reads glossary pairs", () => {
    expect(parsePairs("- dahl = water\nkorr: stone\nhello")).toEqual([
      { term: "dahl", meaning: "water" },
      { term: "korr", meaning: "stone" },
      { term: "hello", meaning: "" },
    ]);
  });
});

describe("economy", () => {
  it("reads absolute and relative currency lines", () => {
    expect(parseCurrency("cp = 1\nsp = 10\ngp = 100")).toEqual([
      { abbr: "cp", worth: 1 }, { abbr: "sp", worth: 10 }, { abbr: "gp", worth: 100 },
    ]);
    expect(parseCurrency("1 gp = 10 sp\n1 sp = 10 cp\n1 crown = 5 gp")).toEqual([
      { abbr: "cp", worth: 1 }, { abbr: "sp", worth: 10 }, { abbr: "gp", worth: 100 }, { abbr: "crown", worth: 500 },
    ]);
    expect(parseCurrency("")).toBe(DEFAULT_CURRENCY);
  });
  it("parses, converts and formats prices", () => {
    expect(parsePrice("2 gp 5 sp")).toBe(250);
    expect(parsePrice("1,200 gp")).toBe(120000);
    expect(parsePrice("a favor")).toBeNull();
    expect(formatPrice(250)).toBe("2 gp 5 sp");
    expect(formatPrice(123456)).toBe("1,234 gp 5 sp");
    expect(formatPrice(123456, DEFAULT_CURRENCY, "pp")).toBe("123 pp 4 gp");
    expect(convert(250, "gp")).toBe(2.5);
    const crowns = parseCurrency("1 gp = 10 sp\n1 sp = 10 cp\n1 crown = 5 gp");
    expect(formatPrice(parsePrice("3 crown", crowns)!, crowns)).toBe("15 gp");
    expect(formatPrice(parsePrice("3 crown", crowns)!, crowns, "crown")).toBe("3 crown");
  });
  it("reads inventory and applies the shop modifier", () => {
    const inv = parseInventory("Rope (50 ft) | 1 gp | 5\n- Potion of Healing | 50 gp\nMystery box");
    expect(inv.map((l) => [l.item, l.price, l.stock])).toEqual([
      ["Rope (50 ft)", 100, 5], ["Potion of Healing", 5000, null], ["Mystery box", null, null],
    ]);
    expect(adjustedPrice(5000, "120")).toBe(6000);
    expect(adjustedPrice(5000, "")).toBe(5000);
    expect(adjustedPrice(1, "10")).toBe(1);
  });
  it("reads ranged and plain table rows and rolls them", () => {
    const rows = parseTable("01-30 | 2d6 × 10 gp\n31-90 | A silver ring\n91-00 | @[Lantern](x)");
    expect(rows.map((r) => [r.min, r.max])).toEqual([[1, 30], [31, 90], [91, 100]]);
    expect(tableDie(rows, "d100")).toBe("1d100");
    expect(tableDie(parseTable("a\nb\nc"), "")).toBe("1d3");
    const r = rollTable(rows, "d100", () => 0);
    expect(r.total).toBe(1);
    expect(r.result).toMatch(/^\d+ gp$/);
    expect(Number(r.result.split(" ")[0]) % 10).toBe(0);
  });
  it("rolls dice inside a result", () => {
    expect(rollInline("3d6 gp and a map", () => 0.999)).toBe("18 gp and a map");
    expect(rollInline("no dice", () => 0.5)).toBe("no dice");
  });
  it("totals the treasury from held loot only", () => {
    const t = treasury([
      { id: "1", name: "Coins", status: "held", fields: { value: "40 gp" } },
      { id: "2", name: "Dagger", status: "held", fields: { value: "2 gp", who: "pc1" } },
      { id: "3", name: "Sold gem", status: "sold", fields: { value: "100 gp" } },
    ]);
    expect(t.party).toBe(4000);
    expect(t.total).toBe(4200);
    expect(t.byHolder.get("pc1")).toBe(200);
  });
});

describe("pantheon and cosmos", () => {
  const rows: GraphRow[] = [
    { id: id(1), name: "Sol", type: "deity", summary: "", status: "", fields: { domains: "Light, War", relations: `${m(2, "Nox")} rival\n${m(3, "Mara")} lover` } },
    { id: id(2), name: "Nox", type: "deity", summary: "", status: "", fields: { domains: "night, trickery", relations: `${m(1, "Sol")} rival` } },
    { id: id(3), name: "Mara", type: "deity", summary: "", status: "", fields: { domains: "Light" } },
    { id: id(4), name: "Dawn Church", type: "church", summary: "", status: "", fields: { deity: id(1) } },
  ];
  it("labels edges from the words around a mention", () => {
    expect(mentionEdges(id(1), `- ${m(2, "Nox")} sworn enemy.`)).toEqual([{ from: id(1), to: id(2), label: "sworn enemy" }]);
    expect(relationTone("sworn enemy")).toBe("rival");
    expect(relationTone("lover")).toBe("ally");
  });
  it("builds cards with domains, churches and relations both ways", () => {
    const p = pantheon(rows);
    expect(p.edges).toHaveLength(2);
    expect(p.domains[0]).toEqual(["light", 2]);
    const mara = p.cards.find((c) => c.name === "Mara")!;
    expect(mara.relations.map((r) => [r.name, r.tone])).toEqual([["Sol", "ally"]]);
    expect(p.cards.find((c) => c.name === "Sol")!.churches.map((c) => c.name)).toEqual(["Dawn Church"]);
  });
  it("lays planes out in rings with the material plane in the middle", () => {
    const planes: GraphRow[] = [
      { id: id(10), name: "The Middle World", type: "plane", summary: "", status: "", fields: { kind: "material", connections: `${m(11, "Fey")} rings` } },
      { id: id(11), name: "Fey", type: "plane", summary: "", status: "", fields: { kind: "transitive" } },
      { id: id(12), name: "Hells", type: "plane", summary: "", status: "", fields: { kind: "outer", connections: `${m(10, "Middle")}\n${m(99, "Gone")}` } },
    ];
    const c = cosmosLayout(planes);
    expect(c.nodes.find((n) => n.id === id(10))).toMatchObject({ x: 500, y: 500, ring: 0 });
    expect(c.edges).toHaveLength(2);
    for (const n of c.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(1000);
    }
  });
});

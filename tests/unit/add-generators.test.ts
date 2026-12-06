import { describe, expect, it } from "vitest";
import { seeded } from "@/lib/dice";
import { ANCESTRIES, nameKind, personName, randomField, randomLine, randomName } from "@/features/create/generators";
import { picksFor } from "@/features/create/plan";

describe("add flow generators", () => {
  it("gives every ancestry names for both genders and a family", () => {
    for (const a of Object.values(ANCESTRIES)) {
      expect(a.feminine.length).toBeGreaterThanOrEqual(10);
      expect(a.masculine.length).toBeGreaterThanOrEqual(10);
      expect(a.family.length).toBeGreaterThanOrEqual(7);
    }
  });

  it("rolls plausible, varied person names and honours the class", () => {
    const rng = seeded(7);
    const names = Array.from({ length: 40 }, () => personName({ gender: "feminine", ancestry: "dwarf", klass: "" }, rng));
    expect(new Set(names).size).toBeGreaterThan(25);
    for (const n of names) expect(n).toMatch(/^[A-Z][\p{L}'-]+ [A-Z][\p{L}'-]+$/u);
    const cleric = personName({ gender: "feminine", ancestry: "human", klass: "cleric" }, seeded(3));
    expect(cleric).toMatch(/^(Sister|Mother) /);
    const paladin = Array.from({ length: 20 }, (_, i) => personName({ gender: "masculine", ancestry: "elf", klass: "paladin" }, seeded(i)));
    expect(paladin.some((n) => n.startsWith("Ser "))).toBe(true);
  });

  it("uses the world's own culture samples when picked", () => {
    const culture = { id: "c1", name: "Duskport", given: ["Ysolde", "Brann", "Maren", "Tobin"], family: ["Varn", "Hale", "Morrow"] };
    const n = personName({ gender: "any", ancestry: "c1", klass: "" }, seeded(1), [culture]);
    expect(n.split(" ")).toHaveLength(2);
  });

  it("knows which types get a name, and rolls one", () => {
    expect(nameKind("npc")).toBe("person");
    expect(nameKind("location")).toBe("place");
    expect(nameKind("faction")).toBe("group");
    expect(nameKind("deity")).toBe("divine");
    for (const t of ["npc", "location", "faction", "item", "deity", "scene"]) expect(randomName(t, { gender: "any", ancestry: "any", klass: "" }, seeded(2))).toBeTruthy();
  });

  it("rolls one-liners and NPC fields", () => {
    expect(randomLine("npc", seeded(1))).toMatch(/ who wants .+\.$/);
    expect(randomLine("secret", seeded(1), { npcs: ["Ysolde Varn"], places: [] })).toMatch(/^Ysolde Varn /);
    expect(randomField("npc", "want", seeded(1))).toBeTruthy();
    expect(randomField("npc", "secret", seeded(1))).toBeNull();
  });

  it("offers roles the DM typed before, after the suggested ones", () => {
    const role = picksFor("npc", { "npc.role": ["Commoner", "merchant"] }).find((p) => p.key === "role");
    expect(role?.kind).toBe("choice");
    if (role?.kind !== "choice") return;
    expect(role.options[0]).toBe("Commoner");
    expect(role.options.filter((o) => o.toLowerCase() === "merchant")).toHaveLength(1);
    expect(role.mine).toEqual(["Commoner"]);
  });
});

describe("generator variety", () => {
  it("doesn't repeat a row until most of the list has come up", async () => {
    const { fresh } = await import("@/features/create/generators");
    const list = Array.from({ length: 20 }, (_, i) => i);
    const rng = seeded(11);
    const rolls = Array.from({ length: 14 }, () => fresh(list, rng));
    expect(new Set(rolls).size).toBe(14);
  });

  it("gives 10 different results in 10 rolls for every NPC generator", () => {
    const rng = seeded(5);
    const any = { gender: "any" as const, ancestry: "any", klass: "" };
    const runs: Record<string, () => string | null> = {
      name: () => randomName("npc", any, rng),
      place: () => randomName("location", any, rng),
      faction: () => randomName("faction", any, rng),
      item: () => randomName("item", any, rng),
      line: () => randomLine("npc", rng),
      role: () => randomField("npc", "role", rng),
      want: () => randomField("npc", "want", rng),
      voice: () => randomField("npc", "voice", rng),
      pressure: () => randomField("npc", "pressure", rng),
      like: () => randomField("npc", "like", rng),
    };
    for (const [k, run] of Object.entries(runs)) {
      const got = Array.from({ length: 10 }, run);
      expect(new Set(got).size, k).toBe(10);
    }
  });
});

import { describe, expect, it } from "vitest";
import { ENTITIES } from "@/features/sample/content";
import { LORE_TYPES } from "@/features/lore/registry";
import { buddyHref, canonCheck, duplicatesOf, guessName, guessTopic, roughSort, ruleHints, rulesTouched, worldGaps, type IndexRow, type RuleRow } from "@/features/worldbuilding/buddy";

const LORE = new Set(LORE_TYPES.map((t) => t.key));
const saltmarch: IndexRow[] = ENTITIES.filter((e) => LORE.has(e.type)).map((e) => ({ id: e.ref, name: e.name, type: e.type, aliases: e.aliases ?? [], summary: e.summary }));

describe("canon check against the Saltmarch sample world", () => {
  it("flags a planted near-duplicate NPC (Marra Vey vs Mara Vey)", () => {
    const dups = duplicatesOf({ type: "npc", name: "Marra Vey" }, saltmarch);
    expect(dups.map((d) => d.name)).toContain("Mara Vey");
    expect(dups.find((d) => d.name === "Mara Vey")?.why).toBe("Similar spelling");
  });

  it("flags a planted same-name place even under another type", () => {
    const dups = duplicatesOf({ type: "lore", name: "The Brinehold" }, saltmarch);
    expect(dups.map((d) => d.name)).toEqual(["Brinehold"]);
  });

  it("doesn't flag a genuinely new name", () => {
    expect(duplicatesOf({ type: "npc", name: "Hesk Coldwater" }, saltmarch)).toEqual([]);
  });

  it("suggests links to entries the idea names, and offers a world rule", () => {
    const rep = canonCheck(
      { type: "npc", name: "Odette Talloway", summary: "A salvager in Brinehold who sells to the governor.", details: "No one can raise the drowned, not even Velura's priests." },
      saltmarch,
      [],
    );
    expect(rep.dups).toEqual([]);
    expect(rep.links.map((l) => l.name)).toContain("Brinehold");
    expect(rep.hints).toEqual([{ text: "No one can raise the drowned, not even Velura's priests.", topic: "death" }]);
  });
});

describe("world rules helpers", () => {
  const rules: RuleRow[] = [
    { id: "r1", name: "No gunpowder", summary: "No gunpowder on the coast.", status: "confirmed", fields: { topic: "tech" } },
    { id: "r2", name: "Gods are distant", summary: "Gods never walk the world.", status: "draft", fields: { topic: "gods" } },
  ];
  it("guesses a topic from words", () => {
    expect(guessTopic("Every spell costs a memory")).toBe("magic");
    expect(guessTopic("The dead walk on Lamp Night")).toBe("death");
    expect(guessTopic("She sells eels")).toBeUndefined();
  });
  it("only rule-like sentences become hints", () => {
    expect(ruleHints("Mara sells fish. Magic always takes a memory.")).toEqual([{ text: "Magic always takes a memory.", topic: "magic" }]);
    expect(ruleHints("Mara sells fish on Saltday.")).toEqual([]);
  });
  it("lists confirmed rules an idea touches, never drafts", () => {
    expect(rulesTouched({ type: "item", name: "Hand cannon", summary: "A gun that fires gunpowder shot." }, rules).map((r) => r.id)).toEqual(["r1"]);
    expect(rulesTouched({ type: "deity", name: "New god", summary: "A god who walks among mortals." }, rules)).toEqual([]);
  });
});

describe("free writing without AI", () => {
  it("splits on blank lines, guesses names and types", () => {
    const out = roughSort("Captain Ilse Merrow: smuggler queen of Gullstone. Secretly pays the priests.\n\nThe Salt Stair - steps cut into the cliff below the harbor town.");
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ name: "Captain Ilse Merrow", type: "npc", summary: "smuggler queen of Gullstone." });
    expect(out[1].name).toBe("The Salt Stair");
  });
  it("names from a capitalized run", () => {
    expect(guessName("Old Pell keeps the ferry")).toBe("Old Pell");
  });
});

describe("What's missing?", () => {
  const base = { links: [], upcoming: new Set<string>(), dupCount: 0, inboxCount: 0, base: "/w/1/build", worldBase: "/w/1" };
  it("puts thin entries met next session first, then rules, then empty core types", () => {
    const rows = [{ id: "n1", name: "Mara", type: "npc", summary: "", fields: {} }];
    const gaps = worldGaps({ ...base, rows, upcoming: new Set(["n1"]), rules: [] });
    expect(gaps[0].key).toBe("thin-n1");
    expect(gaps[1].title).toBe("No world rules yet");
    expect(gaps.some((g) => g.key === "none-faction")).toBe(true);
    expect(gaps.some((g) => g.key === "none-npc")).toBe(false);
  });
  it("names only the rule topics still missing, and draft rules waiting", () => {
    const rules: RuleRow[] = ["magic", "gods", "tech", "death", "travel"].map((t, i) => ({ id: `r${i}`, name: t, summary: t, status: "confirmed", fields: { topic: t } }));
    rules.push({ id: "d", name: "x", summary: "x", status: "draft", fields: { topic: "tone" } });
    const gaps = worldGaps({ ...base, rows: [], rules });
    expect(gaps.find((g) => g.key === "rules")?.title).toBe("No rule yet for time and calendar and tone");
    expect(gaps.find((g) => g.key === "rule-drafts")?.title).toBe("1 world rule draft waits for your OK");
  });
  it("links gaps to the buddy with a type and prompt", () => {
    expect(buddyHref("/w/1/build", { type: "npc", prompt: "A rival" })).toBe("/w/1/build/idea?type=npc&prompt=A+rival");
  });
});

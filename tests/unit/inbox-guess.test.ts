import { describe, expect, it } from "vitest";
import { guessKind, guessKinds, isLoreKind, kindPhrase } from "@/features/inbox/guess";

describe("inbox kind guess", () => {
  it("guesses an NPC from a person with a role", () => {
    expect(guessKind("Old Brena the innkeeper, she wants her son back")?.kind).toBe("npc");
  });
  it("guesses a place", () => {
    expect(guessKind("A drowned temple in the marsh, ruins half under water")?.kind).toBe("location");
  });
  it("guesses a hook", () => {
    expect(guessKind("The harbormaster hires the party to find a missing barge")?.kind).toBe("hook");
  });
  it("guesses a faction, an item and a monster", () => {
    expect(guessKind("The Tidewardens: a guild that controls the locks")?.kind).toBe("faction");
    expect(guessKind("A cracked ring that hums near salt water")?.kind).toBe("item");
    expect(guessKind("Bog ghouls, a swarm of undead under the reeds")?.kind).toBe("creature");
  });
  it("returns nothing for text with no clues", () => {
    expect(guessKind("hmm")).toBeNull();
    expect(guessKinds("")).toEqual([]);
  });
  it("gives at most two guesses, best first", () => {
    const g = guessKinds("Captain Voss of the smugglers' guild hides a stolen relic in the old tower");
    expect(g.length).toBe(2);
    expect(g[0].score).toBeGreaterThanOrEqual(g[1].score);
  });
  it("files hooks as blocks and the rest as lore", () => {
    expect(isLoreKind("hook")).toBe(false);
    expect(isLoreKind("npc")).toBe(true);
    expect(isLoreKind("thread")).toBe(false);
  });
});

describe("kindPhrase", () => {
  it("picks a or an", () => {
    expect(kindPhrase("NPC")).toBe("an NPC");
    expect(kindPhrase("Item")).toBe("an item");
    expect(kindPhrase("Place")).toBe("a place");
    expect(kindPhrase("Hook")).toBe("a hook");
  });
});

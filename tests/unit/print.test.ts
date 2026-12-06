import { describe, expect, it } from "vitest";
import { cardSize, initials, itemCard, npcTent, pcTent, spellCard } from "@/features/print/cards";

describe("print cards", () => {
  it("makes NPC tents with a player side and a DM side", () => {
    const t = npcTent({ id: "1", name: "Ysolde Varn", type: "npc", summary: "Harbormaster", fields: { role: "Harbormaster", want: "To hide the @[ledger](00000000-0000-4000-8000-000000000001)", voice: "Clipped" } });
    expect(t.front).toBe("Ysolde Varn");
    expect(t.back).toEqual(["Wants: To hide the ledger", "Voice: Clipped"]);
    expect(initials("Ysolde Varn")).toBe("YV");
    expect(initials("Rook")).toBe("R");
  });
  it("puts PC stats on the DM side", () => {
    const t = pcTent({ id: "2", name: "Mira", type: "pc", summary: "Tiefling warlock 3", fields: { player: "Jo", ac: "13", hp_max: "21", init: "2", passive: "11" } });
    expect(t.sub).toBe("Tiefling warlock 3 · played by Jo");
    expect(t.back).toEqual(["AC 13   HP 21   Init +2   Passive 11"]);
  });
  it("shapes item and spell cards", () => {
    expect(itemCard({ id: "3", name: "Lantern", type: "item", summary: "Brass", fields: { rarity: "rare", does: "Shows **drowned** things" } })).toMatchObject({ kicker: "rare item", body: "Shows drowned things", footer: "Brass" });
    const c = spellCard({ id: "4", name: "Shield", data: { level: 1, school: { name: "Abjuration" }, casting_time: "Reaction", range: "Self", components: ["V", "S"], duration: "1 round", description: "An invisible barrier." } });
    expect(c.kicker).toBe("1st-level abjuration");
    expect(c.lines).toEqual([["Casting time", "Reaction"], ["Range", "Self"], ["Components", "V, S"], ["Duration", "1 round"]]);
    expect(spellCard({ id: "5", name: "Light", data: { level: 0, school: { name: "Evocation" }, desc: ["a", "b"] } })).toMatchObject({ kicker: "Evocation cantrip", body: "a\n\nb" });
    expect(cardSize({ ...c, body: "x".repeat(1000) })).toBe("tiny");
  });
});

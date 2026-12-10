import { describe, expect, it } from "vitest";
import { ADD_GROUPS, ADD_KINDS, addHref, filterGroups, guessKinds, mentionedEntries, GROUP_ORDER, menuKinds, textRole } from "@/features/create/catalog";
import { connectedLine, draftableFields, idList, picksFor, prepSectionFor } from "@/features/create/plan";
import { TYPES } from "@/features/lore/registry";

const W = "00000000-0000-4000-8000-000000000001";
const C = "00000000-0000-4000-8000-000000000002";

describe("add catalog", () => {
  it("lists every lore and story type exactly once, plus the non-lore things", () => {
    const keys = ADD_KINDS.map((k) => k.key);
    for (const t of TYPES) expect(keys).toContain(t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of ["session", "map", "image", "handout", "hb_monster", "hb_spell", "hb_item"]) expect(keys).toContain(k);
    expect(ADD_GROUPS.every((g) => g.kinds.length > 0)).toBe(true);
    expect(ADD_KINDS.every((k) => k.blurb.length > 0)).toBe(true);
  });

  it("search matches labels, blurbs and extra words", () => {
    const keys = (q: string) => filterGroups(q).flatMap((g) => g.kinds.map((k) => k.key));
    expect(keys("monster")).toEqual(expect.arrayContaining(["creature", "hb_monster"]));
    expect(keys("town")).toContain("location");
    expect(keys("letter")).toContain("handout");
    expect(keys("zzzz")).toEqual([]);
    expect(keys("")).toHaveLength(ADD_KINDS.length);
  });

  it("lore types open the guided flow with name and campaign; others open their own page", () => {
    expect(addHref("npc", { worldId: W, campaignId: C, name: " Brine Witch " })).toBe(`/w/${W}/lore/new?type=npc&name=Brine+Witch&campaign=${C}`);
    expect(addHref("map", { worldId: W })).toBe(`/w/${W}/maps`);
    expect(addHref("session", { worldId: W, campaignId: C })).toBe(`/w/${W}/c/${C}`);
    expect(addHref("hb_spell", { worldId: W })).toBe("/library/monsters?tab=spell");
    expect(addHref("inbox", { worldId: W })).toBe(`/w/${W}/inbox`);
  });
});

describe("add flow plan", () => {
  it("asks at most four tap questions, suggested roles first and status last", () => {
    for (const t of TYPES) expect(picksFor(t.key).length).toBeLessThanOrEqual(4);
    const npc = picksFor("npc");
    expect(npc[0]).toMatchObject({ key: "role", kind: "choice" });
    expect(npc.at(-1)).toMatchObject({ kind: "status" });
    expect(picksFor("item").map((p) => p.key)).toEqual(["rarity", "holder", "attunement", "status"]);
    expect(picksFor("lore")).toEqual([]);
  });

  it("never asks about history logs or free text", () => {
    for (const t of TYPES) for (const p of picksFor(t.key)) expect(p.key.endsWith("_log")).toBe(false);
  });

  it("files new entries into the matching prep section", () => {
    expect(prepSectionFor("npc")).toBe("npcs");
    expect(prepSectionFor("clue")).toBe("secrets");
    expect(prepSectionFor("site")).toBe("locations");
    expect(prepSectionFor("scene")).toBe("scenes");
  });

  it("writes links as @-mentions and keeps only ids from URL lists", () => {
    expect(connectedLine([{ id: "a", name: "Brann [the] Bold" }])).toBe("Connected to @[Brann the Bold](a).");
    expect(connectedLine([])).toBe("");
    expect(idList(`${W}, nope ,${C}`)).toEqual([W, C]);
  });
});

describe("describe it", () => {
  it("guesses the kind from a sentence", () => {
    expect(guessKinds("a smuggler captain who owes Brann money")[0].key).toBe("npc");
    expect(guessKinds("a flooded crypt under the old mill")[0].key).toBe("site");
    expect(guessKinds("the thieves guild that runs the docks")[0].key).toBe("faction");
    expect(guessKinds("a cursed ring that whispers")[0].key).toBe("item");
    expect(guessKinds("zzz qqq www")).toHaveLength(3);
  });

  it("reads short text as a name and sentences as a description", () => {
    expect(textRole("Brine Witch")).toBe("name");
    expect(textRole("a smuggler who owes Brann")).toBe("summary");
    expect(textRole("one two three four five")).toBe("summary");
  });

  it("finds lore named in the description", () => {
    const index = [{ id: "1", name: "Brann Ironhand" }, { id: "2", name: "Duskport" }, { id: "3", name: "Ox" }, { id: "4", name: "Captain Marrow" }];
    expect(mentionedEntries("a captain who owes Brann money in Duskport", index).map((e) => e.id)).toEqual(["1", "2"]);
  });

  it("the menu is 40 kinds in 8 groups; search still finds the rest (choice 9 A)", () => {
    expect(GROUP_ORDER).toEqual(ADD_GROUPS.map((g) => g.key));
    expect(ADD_GROUPS).toHaveLength(8);
    expect(ADD_GROUPS.flatMap(menuKinds)).toHaveLength(40);
    expect(ADD_GROUPS.map((g) => g.label)).toEqual(["People", "Places", "Factions & gods", "Story", "Session prep", "Props", "Rules", "Notes"]);
    for (const k of ["room", "clue", "hb_spell", "loot"]) expect(filterGroups(k.replace("hb_", "")).flatMap((g) => g.kinds).some((x) => x.key === k)).toBe(true);
  });
});

describe("draft the rest", () => {
  it("drafts free-text fields only", () => {
    const keys = draftableFields("npc").map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(["voice", "says", "secret"]));
    expect(keys).not.toContain("attitude_log");
    expect(keys).not.toContain("relations");
    expect(keys).not.toContain("attitude");
  });
});

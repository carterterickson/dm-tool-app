import { describe, expect, it } from "vitest";
import { dropBorrowed, mentionLines, placeOnly, mergeWikiFill, nameWords, tagFor, wikiFillFields } from "@/features/models3d/wiki-fill-fields";

describe("wiki fill for 3D and picture requests (note #516)", () => {
  it("asks only for free-text fields, never chips, colours, pictures or detail level", () => {
    const keys = wikiFillFields("character").map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(["ancestry", "face", "outfit", "materials", "wear", "pose", "must"]));
    for (const k of ["use", "print_scale", "level", "colors", "ref_pics", "refs", "oneline"]) expect(keys).not.toContain(k);
    expect(wikiFillFields("building").map((f) => f.key)).not.toContain("inside");
    expect(wikiFillFields("place").map((f) => f.key)).not.toContain("camera");
  });

  it("fills empty fields only and keeps what the DM typed", () => {
    const { answers, filled } = mergeWikiFill({ face: "My face note", pose: "" }, { face: "Wiki face", pose: "Wringing a rag", wear: "  ", hair: "Grey, cropped" });
    expect(answers).toEqual({ face: "My face note", pose: "Wringing a rag", hair: "Grey, cropped" });
    expect(filled).toEqual(["pose", "hair"]);
  });
});

describe("only details about the entry itself (review #528/#529)", () => {
  const lanternrock = "Lanternrock (location)\naspects: Wind that screams through the stair\nOil-black walls\nThe lamp hums when it's lit\nwho: @[Sister Ilse Thorne](11111111-1111-1111-1111-111111111111) and two novices";
  it("keeps only the lines of another entry that name her", () => {
    const lines = mentionLines(lanternrock, nameWords("Sister Ilse Thorne"), "11111111-1111-1111-1111-111111111111");
    expect(lines).toEqual(["who: @[Sister Ilse Thorne](11111111-1111-1111-1111-111111111111) and two novices"]);
    expect(nameWords("Sister Ilse Thorne")).not.toContain("sister");
  });
  it("tags places as settings", () => {
    expect(tagFor("entity", "location")).toBe("setting");
    expect(tagFor("entity", "npc")).toBe("other");
    expect(tagFor("session")).toBe("story");
  });
  it("drops lines lifted from a place, keeps lines about her", () => {
    const own = "Sister Ilse Thorne (npc)\nKeeper of Lanternrock, devout and frightened. Grey keeper's habit.";
    const out = dropBorrowed({ mood: "Oil-black walls\nWind that screams through the stair", outfit: "Grey keeper's habit\nOil-blackened apron" }, own, lanternrock);
    expect(out).toEqual({ outfit: "Grey keeper's habit\nOil-blackened apron" });
  });

  it("keeps details about her written in a place's entry (Codex on #544)", () => {
    const place = "Lanternrock (location)\nOil-black walls\nIlse wears a red velvet cloak and has a scar across her left cheek.";
    const words = nameWords("Sister Ilse Thorne");
    const own = "Sister Ilse Thorne (npc)";
    const out = dropBorrowed({ outfit: "Red velvet cloak", face: "A scar across her left cheek", mood: "Oil-black walls" }, own, placeOnly(place, words, "x"));
    expect(out).toEqual({ outfit: "Red velvet cloak", face: "A scar across her left cheek" });
  });
});

describe("dropBorrowed: word-for-word place lines (review #552)", () => {
  it("drops a place's line even when the entry shares a word with it", async () => {
    const { dropBorrowed } = await import("@/features/models3d/wiki-fill-fields");
    const own = "Sister Ilse Thorne. A rag black with oil tucked in her belt. A brass hand-lantern, always lit.";
    const place = "Wind that screams through the stair\nOil-black walls\nThe lamp hums when it's lit";
    expect(dropBorrowed({ mood: "Oil-black walls\nWarm amber light from her hand-lantern" }, own, place)).toEqual({ mood: "Warm amber light from her hand-lantern" });
  });
});

describe("dropBorrowed keeps a phrase the entry itself says (Codex on #582)", () => {
  it("keeps the cloak both the entry and the place mention", async () => {
    const { dropBorrowed } = await import("@/features/models3d/wiki-fill-fields");
    expect(dropBorrowed({ outfit: "Red velvet cloak" }, "Ilse wears a red velvet cloak.", "A red velvet cloak hangs on a peg.")).toEqual({ outfit: "Red velvet cloak" });
  });
});

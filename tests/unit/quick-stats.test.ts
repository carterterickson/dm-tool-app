import { describe, expect, it } from "vitest";
import { cleanStats, parseParty, parseStats } from "@/features/party/quick-stats";

describe("party quick stats", () => {
  it("reads a line of stats in many spellings", () => {
    expect(parseStats("AC 18, HP 31, Init +1, PP 13, Ins 11, Inv 12, Speed 30 ft, Saves Str +5 Con +4")).toEqual({
      saves: "Str +5, Con +4",
      ac: "18",
      hp_max: "31",
      init: "1",
      passive: "13",
      passive_insight: "11",
      passive_investigation: "12",
      speed: "30",
    });
    expect(parseStats("Armor Class: 15 / Hit Points 22 / Initiative −1")).toEqual({ ac: "15", hp_max: "22", init: "-1" });
    expect(parseStats("nothing useful")).toEqual({});
  });
  it("matches lines to PCs by full or first name", () => {
    const pcs = [
      { id: "1", name: "Rook" },
      { id: "2", name: "Mira Vell" },
      { id: "3", name: "Tamsín" },
    ];
    const rows = parseParty("Rook: AC 18, HP 31\nmira - AC 12 HP 20\nTamsin | PP 15\nStranger: AC 10\njust text", pcs);
    expect(rows.map((r) => [r.name, r.id])).toEqual([
      ["Rook", "1"],
      ["mira", "2"],
      ["Tamsin", "3"],
      ["Stranger", null],
    ]);
    expect(rows[2].stats).toEqual({ passive: "15" });
  });
  it("cleans values before saving", () => {
    expect(cleanStats({ ac: " 18 ", hp_max: "lots", init: "+2", saves: "Dex +5" })).toEqual({
      ac: "18",
      hp_max: "",
      init: "2",
      passive: "",
      passive_insight: "",
      passive_investigation: "",
      speed: "",
      saves: "Dex +5",
    });
  });
});

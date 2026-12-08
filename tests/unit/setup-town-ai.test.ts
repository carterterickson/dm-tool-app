import { describe, expect, it } from "vitest";
import { parseTown, SETUP_ASK } from "@/features/ai/setup-suggest-kinds";

describe("starting place AI option (note on #344)", () => {
  it("asks for the three people too", () => {
    expect(SETUP_ASK.town).toContain("three people the party meets");
  });
  it("splits name, details and people", () => {
    const t = parseTown(
      "Duskport — houses on stilts over black water; bells ring for the drowned; the docks flood every night | Ysolde Varn: harbormaster who owes the Tide Guild | Brann Kettle: innkeeper who hears everything | Old Pell — ferryman, knows the old channels",
    );
    expect(t.name).toBe("Duskport");
    expect(t.aspects).toEqual(["houses on stilts over black water", "bells ring for the drowned", "the docks flood every night"]);
    expect(t.npcs).toEqual([
      { name: "Ysolde Varn", note: "harbormaster who owes the Tide Guild" },
      { name: "Brann Kettle", note: "innkeeper who hears everything" },
      { name: "Old Pell", note: "ferryman, knows the old channels" },
    ]);
  });
  it("copes with an option that has no people", () => {
    expect(parseTown("Duskport — stilts; bells; tar")).toEqual({ name: "Duskport", aspects: ["stilts", "bells", "tar"], npcs: [] });
  });
});

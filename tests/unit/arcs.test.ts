import { describe, expect, it } from "vitest";
import { arcLines, arcStage, arcView, factionGoals, factionLines, leadingQuestion, LEADING_QUESTIONS, trackerWarnings } from "@/features/story/arcs";
import { nextGoal } from "@/features/story/living";
import type { StoryRow } from "@/features/sessions/prep";

const row = (id: string, type: string, fields: Record<string, string>, status = "active"): StoryRow => ({ id, name: id, type, status, summary: "", fields });

describe("Character Arcs sheet", () => {
  it("reports which half of the arc is missing", () => {
    expect(arcView(row("a", "pc", {})).missing).toBe("both");
    expect(arcView(row("a", "pc", { struggle: "guilt" })).missing).toBe("obstacle");
    expect(arcView(row("a", "pc", { obstacle: "the Guild" })).missing).toBe("struggle");
    expect(arcView(row("a", "pc", { obstacle: "the Guild", fears: "pride" })).missing).toBeNull();
  });

  it("maps old arc stages to the book's stages", () => {
    expect(arcStage("rising")).toBe("rising action");
    expect(arcStage("crisis")).toBe("climax");
    expect(arcStage("climax")).toBe("climax");
    expect(arcView(row("a", "pc", { arc_type: "bogus" })).type).toBeNull();
  });

  it("asks leading questions aimed at the missing half, for any d20 roll", () => {
    const struggles = new Set(LEADING_QUESTIONS.filter((q) => q.finds === "struggle").map((q) => q.q));
    for (let n = 1; n <= 20; n++) expect(struggles.has(leadingQuestion("struggle", n))).toBe(true);
    expect(LEADING_QUESTIONS.map((q) => q.q)).toContain(leadingQuestion("both", 20));
  });

  it("writes one prep line per PC with warnings", () => {
    const lines = arcLines(
      [row("Mira", "pc", { arc_type: "connecting", obstacle: "Her patron @[Duskport](00000000-0000-0000-0000-000000000020)", struggle: "a broken bond", arc_stage: "rising" }), row("Rook", "pc", {})],
      new Set(["Rook"]),
    );
    expect(lines[0]).toEqual({ text: "Mira: Connecting · vs Her patron Duskport · struggles with a broken bond · rising action", warn: undefined });
    expect(lines[1]).toEqual({ text: "Rook: no arc yet", warn: "needs a spotlight moment" });
  });
});

describe("Faction tracker", () => {
  const guild = row("Guild", "faction", { goal: "Own the harbor", goal_mid: "Win the vote", goal_short_1: "Buy Quell", power: "3", role: "antagonist", rivals: "@x" });
  const smugglers = row("Smugglers", "faction", { goal: "Find Marrow", power: "2" });

  it("counts missing goals and picks the next goal to work on", () => {
    expect(factionGoals(guild).missing).toBe(1);
    expect(nextGoal(guild)).toBe("Buy Quell");
    expect(nextGoal(smugglers)).toBe("Find Marrow");
  });

  it("lists stronger factions first for the world turn", () => {
    expect(factionLines([smugglers, guild])).toEqual([
      { text: "Guild (antagonist): working on Buy Quell", warn: "1 goal missing" },
      { text: "Smugglers: working on Find Marrow", warn: "3 goals missing" },
    ]);
  });

  it("warns when no factions oppose each other", () => {
    expect(trackerWarnings([guild, smugglers])).toEqual([]);
    expect(trackerWarnings([smugglers, row("Church", "faction", {})])).toHaveLength(2);
  });
});

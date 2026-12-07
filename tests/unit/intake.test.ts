import { describe, expect, it } from "vitest";
import { DEFAULT_SECTIONS, LEGACY_SECTIONS } from "@/features/sessions/prep";
import { freeShortGoal, home, HOMES, ideaLine, ideaNotes, shelfLines, sourceLabel, type ShelfIdea } from "@/features/lore/intake";

describe("idea intake", () => {
  it("writes one line from the idea and its developed answers", () => {
    expect(ideaLine("A bell\nrings at night")).toBe("A bell · rings at night");
    expect(ideaLine("Bell", { ignored: "The town goes deaf", where: "Duskport", who: "The ringer", what: "An extra toll", why: "Rook's brother", how: "They hear it", source: "player" })).toBe(
      "Bell · Who: The ringer · What: An extra toll · Where: Duskport · Why care: Rook's brother · How they meet it: They hear it · If ignored: The town goes deaf · Player request",
    );
    expect(ideaLine("Bell", { source: "player", from: "Jo" })).toBe("Bell · Request from Jo");
  });

  it("keeps every answer and the source as notes for a merge or a filing", () => {
    expect(ideaNotes({ who: "The ringer", ignored: "Silence", source: "player", from: "Jo" })).toBe("- **Who:** The ringer\n- **If ignored:** Silence\n- **From:** Jo");
    expect(ideaNotes({ source: "table" })).toBe("- **From:** the table");
    expect(ideaNotes({})).toBe("");
  });

  it("labels where an idea came from", () => {
    expect(sourceLabel({ source: "player", from: "Jo" })).toBe("Request from Jo");
    expect(sourceLabel({ source: "player" })).toBe("Player request");
    expect(sourceLabel({ source: "table" })).toBe("From the table");
    expect(sourceLabel({})).toBeNull();
  });

  it("puts parked ideas first, then player requests, at most 8", () => {
    const ideas: ShelfIdea[] = [
      { id: "a", name: "Mine", fields: {} },
      { id: "b", name: "Asked", fields: { source: "player", from: "Jo" } },
      { id: "c", name: "Parked", fields: { parked: "2026-12-01" } },
      ...Array.from({ length: 8 }, (_, i) => ({ id: `x${i}`, name: `Extra ${i}`, fields: {} })),
    ];
    const lines = shelfLines(ideas);
    expect(lines).toHaveLength(8);
    expect(lines.slice(0, 2)).toEqual([
      { text: "Parked", warn: "parked" },
      { text: "Asked", warn: "request from Jo" },
    ]);
    expect(lines[2]).toEqual({ text: "Mine", warn: undefined });
  });

  it("finds the next empty short-term goal on a faction", () => {
    expect(freeShortGoal({})).toBe("goal_short_1");
    expect(freeShortGoal({ goal_short_1: "Buy the docks", goal_short_2: " " })).toBe("goal_short_2");
    expect(freeShortGoal({ goal_short_1: "a", goal_short_2: "b" })).toBeNull();
  });

  it("knows each home and where prep homes land", () => {
    expect(home("bang")).toMatchObject({ section: "world_turn", prefix: "Bang: " });
    expect(home("arc")?.section).toBeNull();
    expect(home("nope")).toBeNull();
    expect(new Set(HOMES.map((h) => h.key)).size).toBe(HOMES.length);
    const keys = new Set([...DEFAULT_SECTIONS, ...LEGACY_SECTIONS].map((s) => s.key));
    for (const h of HOMES) if (h.section) expect(keys.has(h.section)).toBe(true);
  });
});

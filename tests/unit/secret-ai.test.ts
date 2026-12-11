import { describe, expect, it } from "vitest";

import { CLUES_FOR, parseSecret, secretHint } from "@/features/story/ai-parse";

// Card #580: AI secrets weighted by importance, with the clues that point to them.
describe("parseSecret", () => {
  it("reads the level, the secret, why it matters and each clue with where", () => {
    const r = parseSecret(
      "Key: Orrin sank the Gannet himself — It turns Wren's friend into the man who drowned her sister.\nClue: The Gannet's logbook in Orrin's sea chest — The Gull & Anchor, upstairs\nClue: Mara Vey saw Orrin row out — Brinehold docks\nClue: Salvage tokens on any wrecker",
    );
    expect(r).toEqual({
      name: "Orrin sank the Gannet himself",
      summary: "It turns Wren's friend into the man who drowned her sister.",
      importance: 3,
      clues: [
        { name: "The Gannet's logbook in Orrin's sea chest", where: "The Gull & Anchor, upstairs" },
        { name: "Mara Vey saw Orrin row out", where: "Brinehold docks" },
        { name: "Salvage tokens on any wrecker", where: "" },
      ],
    });
  });
  it("uses the asked-for level when the option names none", () => {
    expect(parseSecret("The Lamp-Mother is bribed\nClue: Oil receipts — the tavern", 1).importance).toBe(1);
  });
  it("keeps hyphenated words whole and takes numbered or bulleted clue lines", () => {
    const r = parseSecret("(Useful) The keeper's son is a wrecker\n- Clue 1: An oil-soaked rope - the chapel\n• clue 2. A boast at the bar");
    expect(r.importance).toBe(2);
    expect(r.clues).toEqual([
      { name: "An oil-soaked rope", where: "the chapel" },
      { name: "A boast at the bar", where: "" },
    ]);
  });
  it("caps lengths and clue count", () => {
    const r = parseSecret(`Minor: ${"a".repeat(300)}\n${Array.from({ length: 9 }, (_, i) => `Clue: c${i}`).join("\n")}`);
    expect(r.name.length).toBeLessThanOrEqual(200);
    expect(r.clues).toHaveLength(5);
  });
});

describe("secretHint", () => {
  it("asks for the right number of clue lines per level", () => {
    for (const n of [1, 2, 3] as const) expect(secretHint(n).match(/^Clue: /gm)).toHaveLength(CLUES_FOR[n]);
    expect(CLUES_FOR).toEqual({ 1: 1, 2: 2, 3: 3 });
  });
  it("asks a mix for one of each level", () => {
    const h = secretHint("mix");
    expect(h).toContain("one Key, one Useful and one Minor");
    expect(h.match(/^Clue: /gm)).toHaveLength(6);
  });
  it("fits suggestFields' 1,500-character hint limit at every level (Codex on #587)", () => {
    for (const l of [1, 2, 3, "mix"] as const) expect(secretHint(l).length).toBeLessThanOrEqual(1500);
  });
});

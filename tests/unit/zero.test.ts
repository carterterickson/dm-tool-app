import { describe, expect, it } from "vitest";
import { answerTitle, drawQuestion, formatBonds, intakeDone, listLines, parseBonds, QUESTIONS, unbonded } from "@/features/zero/zero";

const A = "00000000-0000-4000-8000-000000000051";
const B = "00000000-0000-4000-8000-000000000052";
const R = "00000000-0000-4000-8000-000000000050";

describe("session zero (F-02.02)", () => {
  it("draws a question nobody has answered", () => {
    const used = QUESTIONS.slice(1).map((x) => x.q);
    expect(drawQuestion(used, () => 0.99)).toBe(QUESTIONS[0].q);
    // All used: any question still comes back.
    expect(QUESTIONS.map((x) => x.q)).toContain(drawQuestion(QUESTIONS.map((x) => x.q), () => 0));
    // "Another question" skips the one on screen.
    expect(drawQuestion([], () => 0, [QUESTIONS[0].q])).toBe(QUESTIONS[1].q);
  });

  it("titles an answer from its first sentence", () => {
    expect(answerTitle("What god do you distrust?", "The Bell Mother. She drowned my village.", "Mira")).toBe("The Bell Mother");
    expect(answerTitle("What god do you distrust?", "x".repeat(80), "Mira")).toBe("Mira: What god do you distrust");
  });

  it("reads, writes and checks party bonds both ways", () => {
    const text = `@[Mira](${A}) — she patched him up\n@[Tamsin](${B})`;
    const bonds = parseBonds(text);
    expect(bonds).toEqual([
      { id: A, name: "Mira", how: "she patched him up" },
      { id: B, name: "Tamsin", how: "" },
    ]);
    expect(formatBonds(bonds)).toBe(text);
    const pcs: { id: string; name: string; fields: Record<string, string> }[] = [
      { id: R, name: "Rook", fields: { bonds: `@[Mira](${A}) — dock brawl` } },
      { id: A, name: "Mira", fields: {} },
      { id: B, name: "Tamsin", fields: {} },
    ];
    expect(unbonded(pcs)).toEqual(["Tamsin"]);
  });

  it("cleans lines and veils and counts the intake", () => {
    expect(listLines("- Spiders\n\nSpiders\n• Harm to children ")).toEqual(["Spiders", "Harm to children"]);
    expect(intakeDone({ goals: "x", fears: " ", hooks: "y" })).toBe(2);
  });
});

it("question deck has 60 unique prompts across themes", () => {
  expect(QUESTIONS.length).toBeGreaterThanOrEqual(60);
  expect(new Set(QUESTIONS.map((x) => x.q)).size).toBe(QUESTIONS.length);
  expect(new Set(QUESTIONS.map((x) => x.topic)).size).toBeGreaterThanOrEqual(8);
});

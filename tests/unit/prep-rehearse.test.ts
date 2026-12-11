import { describe, expect, it } from "vitest";
import { rehearseLines, replaceLine } from "@/features/sessions/prep-rehearse-lines";
import type { PrepBlock } from "@/features/blocks/catalog";

const block = (id: string, name: string, fields: Record<string, string>) => ({ id, name, fields }) as unknown as PrepBlock;

describe("Rehearse aloud lines (usage test pick, Dec 10)", () => {
  const blocks = [block("a", "Pier", { read_aloud: "Fog on the pier.", npc_lines: "Pell: Eels!\nPell: Go away." }), block("b", "Spare", { read_aloud: "Not tonight." })];
  it("takes tonight's blocks in order: read-aloud first, then each NPC line", () => {
    const l = rehearseLines(["a"], blocks, {});
    expect(l.map((x) => x.text)).toEqual(["Fog on the pier.", "Pell: Eels!", "Pell: Go away."]);
  });
  it("uses what the DM just typed over the saved block", () => {
    expect(rehearseLines(["a"], blocks, { a: { read_aloud: "New fog." } })[0].text).toBe("New fog.");
  });
  it("replaces one NPC line and keeps the others", () => {
    const line = rehearseLines(["a"], blocks, {})[2];
    expect(replaceLine("Pell: Eels!\nPell: Go away.", line, "Pell: Off with you.")).toBe("Pell: Eels!\nPell: Off with you.");
  });
});

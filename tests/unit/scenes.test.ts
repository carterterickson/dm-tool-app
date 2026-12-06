import { describe, expect, it } from "vitest";
import { moveScene, parseDialogue, parseOutcomes, sortScenes, type SceneRow } from "@/features/scenes/scene";

const B = "00000000-0000-4000-8000-000000000011";
const row = (id: string, order: string, status = "ready"): SceneRow => ({ id, name: id, status, summary: "", fields: { order } });

describe("scenes", () => {
  it("reads NPC lines, branches and notes", () => {
    expect(parseDialogue(`@[Brann](${B}): Coin first.\n- If they threaten: He calls the watch.\nMira: Not now.\nHe keeps polishing the mug.`)).toEqual([
      { kind: "line", speaker: { id: B, name: "Brann" }, text: "Coin first." },
      { kind: "branch", when: "If they threaten", text: "He calls the watch." },
      { kind: "line", speaker: { id: "", name: "Mira" }, text: "Not now." },
      { kind: "note", text: "He keeps polishing the mug." },
    ]);
  });

  it("links outcomes to what they touch", () => {
    expect(parseOutcomes(`They learn @[The ledger](${B})\n\nNothing happens`)).toEqual([
      { text: `They learn @[The ledger](${B})`, links: [{ id: B, name: "The ledger" }] },
      { text: "Nothing happens", links: [] },
    ]);
  });

  it("sorts open scenes by order, unordered last, played and skipped at the end", () => {
    const list = [row("c", ""), row("a", "2"), row("done", "1", "played"), row("b", "1"), row("maybe", "3", "maybe")];
    expect(sortScenes(list).map((s) => s.id)).toEqual(["b", "a", "maybe", "c", "done"]);
  });

  it("moves a scene and renumbers the open ones", () => {
    const list = [row("a", "1"), row("b", "2"), row("c", "3"), row("x", "1", "skipped")];
    expect(moveScene(list, "c", -1)).toEqual([
      { id: "a", order: 1 },
      { id: "c", order: 2 },
      { id: "b", order: 3 },
    ]);
    expect(moveScene(list, "a", -1).map((o) => o.id)).toEqual(["a", "b", "c"]);
  });
});

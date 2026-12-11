import { describe, expect, it } from "vitest";
import { pcArcs, stageIndex } from "@/features/story/arcs";
import type { StoryRow } from "@/features/sessions/prep";

const row = (id: string, type: string, fields: Record<string, string>, name = id, status = "active"): StoryRow => ({ id, type, name, status, summary: "", fields });

describe("several arcs per PC (Carter, Dec 11)", () => {
  const pc = row("pc1", "pc", { arc_question: "Will Brannoc face the sea?", arc_type: "destroying", arc_stage: "rising", fears: "Deep water" }, "Brannoc");
  const extra = row("a1", "pc_arc", { pc: "pc1", arc_question: "Will he forgive the crew?", arc_type: "connecting", arc_stage: "inciting incident", hook: "Orrin's favor" }, "Brannoc and the crew");
  const other = row("a2", "pc_arc", { pc: "pc2", arc_question: "Not his" });

  it("lists the arc on the PC first, then its PC arc entries, and leaves out other PCs' arcs", () => {
    const arcs = pcArcs(pc, [pc, extra, other]);
    expect(arcs.map((a) => a.question)).toEqual(["Will Brannoc face the sea?", "Will he forgive the crew?"]);
    expect(arcs[0]).toMatchObject({ onPc: true, editId: "pc1", stage: "rising action", struggle: "Deep water", type: "destroying" });
    expect(arcs[1]).toMatchObject({ onPc: false, editId: "a1", type: "connecting", hook: "Orrin's favor" });
  });

  it("skips the PC's own fields when they hold no arc", () => {
    const bare = row("pc3", "pc", { fears: "Heights" });
    expect(pcArcs(bare, [bare])).toEqual([]);
  });

  it("places a stage on the five-step track", () => {
    expect(stageIndex("climax")).toBe(2);
    expect(stageIndex("")).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { STEP_ASK, suggestPrompt } from "@/features/ai/prep-suggest-kinds";
import { DEFAULT_SECTIONS } from "@/features/sessions/prep";

describe("prep Suggest prompts", () => {
  it("has an ask for every prep step", () => {
    for (const s of DEFAULT_SECTIONS) expect(STEP_ASK[s.key], s.key).toBeTruthy();
  });

  it("names the step, what's there, the rest of prep and the refinement", () => {
    const p = suggestPrompt({
      step: { key: "npcs", title: "NPC cards and the big moment", items: ["Ysolde: wants the ledger"] },
      others: [{ key: "scenes", title: "Situations", items: ["Will they get the ledger first?"] }, { key: "secrets", title: "Secrets and clues", items: [] }],
      count: 3,
      style: "darker",
      previous: ["Brann the dockhand"],
    });
    expect(p).toContain("Prep step: NPC cards and the big moment.");
    expect(p).toContain("- Ysolde: wants the ledger");
    expect(p).toContain("Situations:\n- Will they get the ledger first?");
    expect(p).not.toContain("Secrets and clues:");
    expect(p).toContain("Give 3 options, each an NPC card");
    expect(p).toContain("#1 Brann the dockhand");
    expect(p).toContain("darker and higher stakes");
  });

  it("keeps the read-aloud rules in the location ask", () => {
    expect(STEP_ASK.locations).toMatch(/at most 4 sentences.*ends where the players react/);
  });
});

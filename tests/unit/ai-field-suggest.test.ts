import { describe, expect, it } from "vitest";
import { campaignBrief } from "@/features/ai/brief";
import { fieldPrompt } from "@/features/ai/field-suggest-prompt";
import { ent, sparse } from "../fixtures/ai-worlds";

const base = {
  kind: "Block (a reusable scene piece): Heist, Plan",
  name: "The Bishop's Vault",
  summary: "Steal the reliquary before the vigil ends",
  known: { "Its job in the session": "Climax", "The party's goal": "Get the reliquary out unseen" },
  ask: [{ key: "q_heist_plan_guards", label: "Who guards it", hint: "Two or three named guards", secret: false, long: true }],
  previous: [],
  related: "",
};

describe("fieldPrompt", () => {
  it("asks for three different options when one field is asked", () => {
    const { system, prompt } = fieldPrompt({ ...base, count: 3 });
    expect(system).toContain("three options that are genuinely different");
    expect(prompt).toContain("Return three options for q_heist_plan_guards.");
    expect(prompt).toContain("Name: The Bishop's Vault");
    expect(prompt).toContain("- The party's goal: Get the reliquary out unseen");
    expect(prompt).toContain("q_heist_plan_guards: Who guards it (Two or three named guards) [long]");
    expect(system).toContain("opens with one summary sentence");
  });

  it("asks for one answer per field when filling several", () => {
    const ask = [...base.ask, { key: "q_heist_plan_twist", label: "What goes wrong", hint: "", secret: true, long: true }];
    const { system, prompt } = fieldPrompt({ ...base, ask, count: 1 });
    expect(system).toContain("one answer per field");
    expect(prompt).toContain("q_heist_plan_twist: What goes wrong [secret] [long]");
    expect(prompt).toContain("Return one answer for each field key listed.");
  });

  it("lists earlier options so three more are new ones, and handles an empty form", () => {
    const { prompt } = fieldPrompt({ ...base, name: "", summary: "", known: {}, count: 3, previous: ["Brother Asc and two hounds"], related: "[1] Lore: Saint Orla" });
    expect(prompt).toContain("Name: (not named yet)");
    expect(prompt).toContain("Nothing else written yet.");
    expect(prompt).toContain("<already_offered>");
    expect(prompt).toContain("- Brother Asc and two hounds");
    expect(prompt).toContain("<related_notes>\n[1] Lore: Saint Orla");
  });
});

describe("campaign brief world rules", () => {
  it("sends confirmed world rules and holds back drafts", () => {
    const entities = [
      ...sparse.entities,
      ent("world_rule", "Sky iron", "Ships fly only on sky iron, which rusts in rain", { topic: "Travel" }),
      ent("world_rule", "Storms", "Storm gods answer prayers", { topic: "Religion" }, { status: "draft" }),
    ];
    const b = campaignBrief({ ...sparse, entities }, "lite");
    expect(b).toContain("World rules");
    expect(b).toContain("Travel: Ships fly only on sky iron, which rusts in rain");
    expect(b).not.toContain("Storm gods");
  });
});

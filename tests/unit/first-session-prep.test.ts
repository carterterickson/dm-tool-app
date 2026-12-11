import { describe, expect, it } from "vitest";
import { DEFAULT_SECTIONS, FIRST_LOOK, STEP_GUIDE, firstSessionPrep, readPrep, stepGuide } from "@/features/sessions/prep";

describe("session 1 shows Where things stand instead of Look back", () => {
  const prep = readPrep({ sections: DEFAULT_SECTIONS.map((s) => ({ ...s, items: [] })) });
  it("renames the first step on session 1 only", () => {
    expect(firstSessionPrep(prep, true).sections.find((s) => s.key === "look_back")?.title).toBe(FIRST_LOOK.title);
    expect(firstSessionPrep(prep, false).sections.find((s) => s.key === "look_back")?.title).toBe("Look back");
  });
  it("gives the renamed step its own how-to", () => {
    const sec = firstSessionPrep(prep, true).sections.find((s) => s.key === "look_back")!;
    expect(stepGuide(sec)?.how.join(" ")).toMatch(/Nothing has been played yet/);
    expect(stepGuide({ key: "look_back", title: "Look back" })).toBe(STEP_GUIDE.look_back);
  });
});

describe("new entries' visibility (usage test pick, Dec 10)", () => {
  it("player characters start shared with the party; the rest start DM-only", async () => {
    const { newVisibility } = await import("@/features/lore/registry");
    expect(newVisibility("pc")).toBe("party");
    expect(newVisibility("npc")).toBe("dm");
    expect(newVisibility("secret")).toBe("dm");
  });
});

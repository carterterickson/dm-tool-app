import { describe, expect, it } from "vitest";
import { IDEAS, ideasFor, randomIdea, VIBE_GROUPS, VIBES } from "@/features/start/ideas";
import { MORE_IDEAS } from "@/features/start/ideas-more";
import { NEW_IDEAS_A } from "@/features/start/ideas-new-a";
import { NEW_IDEAS_B } from "@/features/start/ideas-new-b";
import { defaultCampaignName, firstSessionPrep, START_HINT } from "@/features/start/start";

describe("campaign ideas", () => {
  it("has a big list: 27 vibes in 7 groups, 30 one-sentence ideas each, no repeats (#408)", () => {
    const all = ideasFor();
    expect(VIBES.length).toBeGreaterThanOrEqual(27);
    expect(all.length).toBeGreaterThanOrEqual(810);
    for (const v of VIBES) expect(IDEAS[v.key].length, v.key).toBeGreaterThanOrEqual(30);
    for (const g of VIBE_GROUPS) expect(VIBES.some((v) => v.group === g)).toBe(true);
    // Every key in the extra lists is a real vibe, so no list is silently dropped.
    const keys = new Set<string>(VIBES.map((v) => v.key));
    for (const list of [MORE_IDEAS, NEW_IDEAS_A, NEW_IDEAS_B]) for (const k of Object.keys(list)) expect(keys.has(k), k).toBe(true);
    expect(new Set(all.map((i) => i.text)).size).toBe(all.length);
    for (const i of all) {
      expect(i.text.length).toBeLessThanOrEqual(300); // fits the pitch box
      expect(i.text.match(/[.!?]/g)?.length).toBe(1); // one sentence
    }
  });
  it("Random stays in the vibe and never repeats the one shown", () => {
    const first = IDEAS.horror[0];
    for (let n = 0; n < 50; n++) {
      const r = randomIdea("horror", first)!;
      expect(r.vibe).toBe("horror");
      expect(r.text).not.toBe(first);
    }
    expect(randomIdea(undefined, undefined, () => 0)!.text).toBe(IDEAS.heroic[0]);
  });
});

describe("start a campaign", () => {
  it("names a blank campaign after its world", () => {
    expect(defaultCampaignName("Sample: The Saltmarch")).toBe("New Saltmarch campaign");
    expect(defaultCampaignName("Eberron")).toBe("New Eberron campaign");
    expect(defaultCampaignName("")).toBe("New campaign");
    expect(defaultCampaignName("x".repeat(200)).length).toBeLessThanOrEqual(120);
  });
  it("puts the start situation in a Strong start section", () => {
    const prep = firstSessionPrep("The ferry sinks.");
    expect(prep.sections.find((s) => s.key === "strong_start")?.items[0].text).toBe("The ferry sinks.");
  });
  it("asks the AI for an opening in motion with an acting NPC and a choice, within the hint limit (#408)", () => {
    expect(START_HINT.length).toBeLessThanOrEqual(800);
    expect(START_HINT).toMatch(/pitch/);
    expect(START_HINT).toMatch(/NPC who wants something/);
    expect(START_HINT).toMatch(/choice/);
  });
});

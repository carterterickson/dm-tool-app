import { describe, expect, it } from "vitest";
import { IDEAS, ideasFor, randomIdea, VIBES } from "@/features/start/ideas";
import { defaultCampaignName, firstSessionPrep } from "@/features/start/start";

describe("campaign ideas", () => {
  it("has a big list: every vibe has at least 20 one-sentence ideas, no repeats", () => {
    const all = ideasFor();
    expect(all.length).toBeGreaterThanOrEqual(240);
    for (const v of VIBES) expect(IDEAS[v.key].length).toBeGreaterThanOrEqual(20);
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
});

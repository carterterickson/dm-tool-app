import { describe, expect, it } from "vitest";
import { blockChecks, checksIn, leadsIn, passiveNoticers, plainLines } from "@/features/cockpit/checks";

describe("quick checks for Up next (#464)", () => {
  it("reads a check and the words after it", () => {
    expect(checksIn("Perception 12: one mooring line was cut clean, not frayed.")).toEqual([{ skill: "Perception", dc: 12, say: "One mooring line was cut clean, not frayed." }]);
    expect(checksIn("Investigation 13 to notice. Fenmoor livery colour.")).toEqual([{ skill: "Investigation", dc: 13, say: "Fenmoor livery colour." }]);
    expect(checksIn("Insight check (DC 15) shows he lies")).toEqual([{ skill: "Insight", dc: 15, say: "Shows he lies" }]);
    expect(checksIn("insight check DC 14: he is lying")).toEqual([{ skill: "Insight", dc: 14, say: "He is lying" }]);
  });
  it("splits two checks in one note", () => {
    const c = checksIn("Perception 10: smoke. Investigation 15: a burned ledger page.");
    expect(c.map((x) => [x.skill, x.dc, x.say])).toEqual([
      ["Perception", 10, "Smoke."],
      ["Investigation", 15, "A burned ledger page."],
    ]);
  });
  it("finds checks in spots and fields, with where they are", () => {
    const scene = JSON.stringify({ ground: "stone", features: [], sections: [{ name: "The pier", x: 1, y: 1, seen: "Planks", things: [{ kind: "object", name: "Skiffs", who: "Boats", lines: [], dm: "Perception 12: a cut rope." }] }] });
    const c = blockChecks({ id: "b", fields: { scene, look_closer: "Survival 11: tracks lead to the water." } });
    expect(c).toHaveLength(2);
    expect(c[0]).toMatchObject({ skill: "Perception", dc: 12, what: "Skiffs", spot: { n: 1, name: "The pier" }, say: "A cut rope." });
    expect(c[1]).toMatchObject({ skill: "Survival", dc: 11, say: "Tracks lead to the water." });
  });
  it("names who notices without rolling", () => {
    const pcs = [{ name: "Brannoc Ashby", fields: { passive: "12" } }, { name: "Seraphine Vold", fields: { passive: "11" } }, { name: "Wren", fields: {} as Record<string, string> }];
    expect(passiveNoticers(12, pcs)).toEqual(["Brannoc"]);
  });
});

describe("leadsIn", () => {
  it("reads the channel of each lead and leaves checks to Quick checks", () => {
    const l = leadsIn('@[Old Pell](abc): "Ask who paid for new oars."\nSmell: lamp oil on his cuffs\nEvent: a man hurries off\nPerception 12: a cut rope\nThe bell rings', "b");
    expect(l.map((x) => x.channel)).toEqual(["Old Pell says", "Smell", "Event", "Lead"]);
    expect(l[0].text).toBe('"Ask who paid for new oars."');
    expect(new Set(l.map((x) => x.key)).size).toBe(4);
  });
  it("shows @ links as plain names", () => {
    expect(plainLines("- Fenmoor's men walk over to @[Mara Vey](x)\n\n")).toEqual(["Fenmoor's men walk over to Mara Vey"]);
  });
});

describe("checks in leads", () => {
  it("end at their own line", () => {
    const c = blockChecks({ id: "b", fields: { leads: "Perception 12: a cut rope\nEvent: a guard arrives" } });
    expect(c).toHaveLength(1);
    expect(c[0].say).toBe("A cut rope");
  });
});

import { describe, expect, it } from "vitest";
import { planNotes, readPlan } from "@/features/encounters/encounter-plan";
import { splitHandout } from "@/features/handouts/handout-ai";
import { relationshipPrompt } from "@/features/lore/relationship-ai-prompt";
import { parseRumor } from "@/features/story/ai-parse";
import { tableHint } from "@/features/tables/table-ai";

describe("rumor truth (note #428)", () => {
  it("reads the truth after a bar or in brackets", () => {
    expect(parseRumor("Old Pell dives the chapel for coin | partly")).toEqual({ text: "Old Pell dives the chapel for coin", truth: "partly" });
    expect(parseRumor("“The guild cut the lamp” | False — it was the tide")).toEqual({ text: "The guild cut the lamp", truth: "false" });
    expect(parseRumor("The keeper drinks (true)")).toEqual({ text: "The keeper drinks", truth: "true" });
    expect(parseRumor("Half the town owes Mara | partly true").truth).toBe("partly");
  });
  it("keeps brackets that are part of the rumor", () => {
    expect(parseRumor("He found (true love) at the docks | false")).toEqual({ text: "He found (true love) at the docks", truth: "false" });
  });
});

describe("handout rewrites (note #430)", () => {
  it("splits the DM's one line from the handout text", () => {
    expect(splitHandout("Fenmoor asks them to come unarmed\n---\nTo the brave friends,\n\nCome alone.")).toEqual({ gist: "Fenmoor asks them to come unarmed", body: "To the brave friends,\n\nCome alone." });
  });
  it("treats text without the line as all handout", () => {
    expect(splitHandout("To the brave friends,\n\nCome alone.")).toEqual({ gist: "", body: "To the brave friends,\n\nCome alone." });
  });
});

describe("random table AI (note #431)", () => {
  it("tells the AI an entry is one of the thing the table names", () => {
    const h = tableHint("Market Stalls");
    expect(h).toContain('"Market Stalls"');
    expect(h).toMatch(/each entry IS one of them: its name, then what it is or sells/);
    expect(h).toMatch(/ONLY when the name asks for that/);
  });
});

describe("encounter plan (note #429)", () => {
  const plan = readPlan({
    why: ["They want the bell-rope key."],
    terrain: ["- Black water: difficult terrain, hides the ghouls\n- Dry altar: high ground the ghouls won't climb"],
    opening: ["Round 1: The ghouls rise behind the pews and grab the nearest lantern-bearer."],
    twist: ["Round 3: The tide rises to waist height and the eel swarm arrives."],
    breaks: ["When two ghouls fall, the rest sink back into the water."],
    win: ["Ring the tower bell and the ghouls flee for a minute."],
    say_opening: ["Pale shapes surge out of the water behind the pews."],
  });
  it("reads the fight in order, with the twist's round", () => {
    expect(plan.terrain).toEqual([
      { name: "Black water", effect: "difficult terrain, hides the ghouls" },
      { name: "Dry altar", effect: "high ground the ghouls won't climb" },
    ]);
    expect(plan.opening).toBe("The ghouls rise behind the pews and grab the nearest lantern-bearer.");
    expect(plan.twist).toEqual({ round: 3, text: "The tide rises to waist height and the eel swarm arrives." });
  });
  it("writes the notes in fight order", () => {
    expect(planNotes(plan).split("\n").map((l) => l.split(":")[0])).toEqual(["Why they're here", "The ground", "- Black water", "- Dry altar", "Round 1", "  Read aloud", "Round 3 twist", "When it breaks", "Another way to win"]);
    expect(plan.say.opening).toBe("Pale shapes surge out of the water behind the pews.");
  });
});

describe("relationship AI (note #432)", () => {
  const base = {
    from: { name: "Lady Corva Fenmoor", type: "npc", summary: "" },
    to: { name: "Lord Aldric Fenmoor", type: "npc", summary: "" },
    label: "",
    reverse: "",
    note: "",
    related: "",
    previous: [],
  };
  it("lets the AI pick Kind and Attitude unless the DM set them, and dates Since on the calendar", () => {
    const free = relationshipPrompt({ ...base, kind: null, attitude: null, today: "14 Greywater 1203", months: ["Thawmonth", "Greywater"] });
    expect(free.system).toContain("Pick the one that fits.");
    expect(free.system).toContain("before today, 14 Greywater 1203");
    const set = relationshipPrompt({ ...base, kind: "Family", attitude: -2, today: "", months: [] });
    expect(set.system).toContain('The DM chose "Family"');
    expect(set.system).toContain("The DM chose -2");
    expect(set.system).toContain("leave it empty: this world has no calendar");
  });
});

describe("AI hints fit the field-suggest limit", () => {
  it("keeps the table hint under 1500 characters", () => {
    expect(tableHint("A very long table name for the market stalls of the old harbor district").length).toBeLessThan(1500);
  });
});

describe("encounter plan size (Codex on #497)", () => {
  it("keeps the longest possible plan under the 8,000-character notes limit", () => {
    const long = "x".repeat(2000);
    const o = Object.fromEntries(["why", "opening", "twist", "breaks", "win", "say_ground", "say_opening", "say_twist", "say_breaks"].map((k) => [k, [long]]));
    o.terrain = [Array.from({ length: 6 }, () => `Ground: ${long}`).join("\n")];
    expect(planNotes(readPlan(o)).length).toBeLessThan(8000);
  });
});

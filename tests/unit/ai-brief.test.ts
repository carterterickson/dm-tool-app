import { describe, expect, it } from "vitest";
import { campaignBrief, clip, entryText, richness } from "@/features/ai/brief";
import { systemBlocks } from "@/features/ai/client-blocks";
import { CRAFT } from "@/features/ai/craft";
import { cozy, empty, ent, horror, sparse } from "../fixtures/ai-worlds";

describe("campaign brief", () => {
  it("carries a horror campaign's tone, limits, names, party and story", () => {
    const b = campaignBrief(horror);
    expect(b).toContain("Tone: Slow dread, quiet grief");
    expect(b).toContain("gothic horror where faith, guilt and grief");
    expect(b).toMatch(/Lines, never in the game.*Harm to animals; Sexual violence/);
    expect(b).toMatch(/Veils, may happen only off screen.*Torture; Suicide/);
    expect(b).toContain("After the third bell, the dead walk");
    expect(b).toMatch(/Personal names in use: Ansel, Bettany/);
    expect(b).toMatch(/Sister Agathe \(Human cleric 2\): played by Dana; wants: Prove the parish/);
    expect(b).toContain("inner struggle: She lost her faith");
    expect(b).toContain("include them by: Hand him a locked door");
    expect(b).toContain("Thread (hot): Who rings the bells? If nobody acts: Another name rung, another villager taken.");
    expect(b).toContain("The Bell-Ringers (in between): Long-term: Make the living confess. Now: Ring a name at midnight on Sunday.");
    expect(b).toMatch(/Session 2 "The empty cradle": The party found Mercy's cradle/);
    expect(b).not.toContain("How much exists");
  });

  it("tells the AI the table's size and starting level (usage test pick, Your table)", () => {
    const guide = horror.entities.find((e) => e.type === "campaign_guide")!;
    const b = campaignBrief({ ...horror, entities: horror.entities.map((e) => (e === guide ? { ...e, fields: { ...e.fields, party_size: "4", start_level: "3" } } : e)) });
    expect(b).toContain("The table: 4 players, characters start at level 3. Scale foes, DCs and rewards to that.");
    expect(campaignBrief(horror)).not.toContain("The table:");
  });

  it("knows a rules-light cozy game is not 5e", () => {
    const b = campaignBrief(cozy);
    expect(b).toContain("Game: a rules-light system");
    expect(b).not.toContain("D&D 5th edition");
    expect(b).toContain("Nobody dies; the worst fate is embarrassment.");
    expect(b).toContain("This world is still young");
  });

  it("tells the model a sparse or empty world is young, without inventing sections", () => {
    const s = campaignBrief(sparse);
    expect(s).toContain("Pitch: Sky pirates hunt a stolen star");
    expect(s).toContain("Kestrel (Aarakocra ranger 1): wants: Get the star back");
    expect(s).not.toContain("Tone and genre");
    expect(s).not.toContain("Table limits");
    const e = campaignBrief(empty);
    expect(e).toContain("This world is brand new");
    expect(e).toContain("Game: D&D 5th edition, 2024 rules");
    expect(richness(empty.entities, empty.sessions)).toBe("empty");
  });

  it("lite leaves out party, threads, factions and recaps", () => {
    const b = campaignBrief(horror, "lite");
    expect(b).toContain("Tone: Slow dread");
    expect(b).toContain("Lines, never in the game");
    expect(b).not.toContain("Sister Agathe (Human cleric 2)");
    expect(b).not.toContain("Who rings the bells");
    expect(b).not.toContain("Session 2");
  });

  it("stays small on a big world", () => {
    const big = {
      ...horror,
      entities: [
        ...horror.entities,
        ...Array.from({ length: 300 }, (_, i) => ent(i % 3 ? "npc" : "thread", `Person ${i}`, "x ".repeat(200), { stakes: "y ".repeat(200), goals: "z ".repeat(200) }, { status: i % 3 ? "active" : "open" })),
        ...Array.from({ length: 20 }, (_, i) => ent("pc", `Hero ${i}`, "Fighter 5", { goals: "w ".repeat(300) })),
      ],
    };
    const b = campaignBrief(big);
    // ~2.9 characters per token on this model's tokenizer: under ~3,000 tokens even when huge.
    expect(b.length).toBeLessThan(9000);
  });

  it("drops dead PCs and resolved threads", () => {
    const w = { ...horror, entities: [...horror.entities, ent("pc", "Dead Dan", "", {}, { status: "dead" }), ent("thread", "Old case", "Old case", {}, { status: "resolved" })] };
    const b = campaignBrief(w);
    expect(b).not.toContain("Dead Dan");
    expect(b).not.toContain("Old case");
  });

  it("lists existing people with who they are, so a new idea never recasts them (judge run)", () => {
    const w = { ...horror, entities: [...horror.entities, ent("npc", "Mara Vey", "Tired, sharp, honest.", { role: "Harbormaster" }), ent("npc", "Old Pell", "Eel seller on the long pier.")] };
    const b = campaignBrief(w, "lite");
    expect(b).toContain("Mara Vey (Harbormaster)");
    expect(b).toContain("Old Pell (Eel seller on the long pier.)");
    expect(b).toMatch(/Existing people:.*\(player character\)/);
    expect(b).toContain("an existing person keeps their role");
  });
});

describe("prompt helpers", () => {
  it("clip turns mentions into names and cuts at a word", () => {
    expect(clip("Ask @[Mara Vey](0ac26412-210c-44ab-aea8-498b0e704347) about it", 100)).toBe("Ask Mara Vey about it");
    expect(clip("one two three four five six", 12)).toMatch(/…$/);
  });

  it("entryText shows link fields by name and DM notes once", () => {
    const leader = ent("npc", "Mara");
    const e = ent("faction", "Tide Guild", "Dockworkers", { leader: leader.id, method: "strikes" }, { dmFields: { plan: "Seize the harbor" }, secret: "They hide smugglers.\nplan: Seize the harbor" });
    const t = entryText(e, new Map([[leader.id, "Mara"]]));
    expect(t).toContain("leader: Mara");
    expect(t).toContain("plan: Seize the harbor");
    expect(t).toContain("DM-only notes: They hide smugglers.");
    expect(t.match(/Seize the harbor/g)).toHaveLength(1);
  });

  it("puts the craft guide and brief first, cached, and the job after", () => {
    const blocks = systemBlocks("Do the thing.", "## The game\n- Game: x");
    expect(blocks[0].text).toBe(CRAFT);
    expect(blocks[1].text).toContain("<campaign_brief>");
    expect(blocks[1].cache_control).toEqual({ type: "ephemeral" });
    expect(blocks[2]).toEqual({ type: "text", text: "<job>\nDo the thing.\n</job>" });
    const noBrief = systemBlocks("Job");
    expect(noBrief[0].cache_control).toEqual({ type: "ephemeral" });
    expect(noBrief).toHaveLength(2);
  });

  it("leaves abandoned and resolved arcs out of the open story", () => {
    const entities = [
      ...sparse.entities,
      ...["Old feud", "Lost map", "Dead god"].map((n) => ent("arc", n, `${n} plot`, {}, { status: "abandoned" })),
      ent("arc", "Done deal", "finished", {}, { status: "resolved" }),
      ent("arc", "The stolen star", "Find who took it", {}, { status: "active" }),
    ];
    const b = campaignBrief({ ...sparse, entities }, "full");
    expect(b).toContain("The stolen star");
    expect(b).not.toContain("Old feud");
    expect(b).not.toContain("Done deal");
  });
});

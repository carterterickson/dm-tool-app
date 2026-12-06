import { describe, expect, it } from "vitest";
import { firstParagraph, guessType, parseFrontmatter, parseVault, planImport, splitByHeadings, topFolder } from "@/features/vault/parse";

const ysolde = `---
aliases: [The Grey Lady]
tags:
  - duskport
  - Tide Guild
status: alive
---
Harbormaster of [[Duskport]]. Owes the [[The Tide Guild|guild]] money. #harbor

%%She set the fire herself.%%

![[ysolde.png]]
Friends with [[Brann Kettle]] and [[Nobody Here]].
`;

const files = [
  { path: "Vault/NPCs/Ysolde Varn.md", text: ysolde },
  { path: "Vault/NPCs/Brann Kettle.md", text: "Innkeeper of the [[Drowned Eel#Upstairs|Eel]]." },
  { path: "Vault/Places/Duskport/Duskport.md", text: "# Duskport\n\nFog-bound harbor town on stilts." },
  { path: "Vault/Factions/The Tide Guild.md", text: "---\ntype: faction\n---\nDockworkers' guild." },
  { path: "Vault/.obsidian/workspace.json", text: "{}" },
  { path: "Vault/Attachments/ysolde.png", text: "" },
  { path: "Vault/Session notes.md", text: "Talked to [[ysolde varn]] and [[The Grey Lady]]." },
];

describe("vault parsing", () => {
  it("reads frontmatter lists, inline lists and scalars", () => {
    const { data, body } = parseFrontmatter(ysolde);
    expect(data).toEqual({ aliases: ["The Grey Lady"], tags: ["duskport", "Tide Guild"], status: "alive" });
    expect(body.startsWith("Harbormaster")).toBe(true);
    expect(parseFrontmatter("no frontmatter").data).toEqual({});
  });

  it("guesses types from folders, tags and frontmatter", () => {
    expect(guessType("NPCs")).toBe("npc");
    expect(guessType("Places")).toBe("location");
    expect(guessType("Factions & Guilds")).toBe("faction");
    expect(guessType("Magic Items")).toBe("item");
    expect(guessType("Pantheon")).toBe("deity");
    expect(guessType("Session notes")).toBe("lore");
    expect(topFolder("Vault/Places/Duskport/Duskport.md")).toBe("Places");
    expect(topFolder("Vault/Ysolde.md")).toBe("(top level)");
    expect(topFolder("Ysolde.md")).toBe("(top level)");
  });

  it("turns files into notes and skips config and images", () => {
    const { notes, skipped } = parseVault(files);
    expect(skipped).toEqual(["Vault/.obsidian/workspace.json", "Vault/Attachments/ysolde.png"]);
    const y = notes.find((n) => n.name === "Ysolde Varn")!;
    expect(y).toMatchObject({ type: "npc", status: "alive", aliases: ["The Grey Lady"], tags: ["duskport", "tide-guild", "harbor"], dmMd: "She set the fire herself.", images: 1 });
    expect(y.summary).toBe("Harbormaster of Duskport. Owes the guild money. #harbor");
    expect(y.md).not.toContain("%%");
    expect(notes.find((n) => n.name === "The Tide Guild")!.type).toBe("faction");
    expect(notes.find((n) => n.name === "Duskport")!.summary).toBe("Fog-bound harbor town on stilts.");
  });

  it("links wikilinks to new notes, aliases and existing entities; reports the rest", () => {
    let n = 0;
    const { notes } = parseVault(files);
    const plan = planImport(notes, [{ id: "existing-eel", name: "Drowned Eel", aliases: [] }], () => `new-${n++}`);
    const by = Object.fromEntries(plan.planned.map((p) => [p.name, p]));
    expect(by["Ysolde Varn"].md).toContain(`Harbormaster of @[Duskport](${by["Duskport"].id})`);
    expect(by["Ysolde Varn"].md).toContain(`@[guild](${by["The Tide Guild"].id})`);
    expect(by["Ysolde Varn"].md).toContain("and Nobody Here.");
    expect(by["Ysolde Varn"].md).not.toContain("ysolde.png");
    expect(by["Brann Kettle"].md).toBe("Innkeeper of the @[Eel](existing-eel).");
    expect(by["Session notes"].md).toBe(`Talked to @[Ysolde Varn](${by["Ysolde Varn"].id}) and @[Ysolde Varn](${by["Ysolde Varn"].id}).`);
    expect(plan.unresolved).toEqual([{ name: "Nobody Here", count: 1 }]);
    expect(plan.linked).toBe(6);
  });

  it("marks notes that already exist as duplicates", () => {
    const { notes } = parseVault(files);
    const plan = planImport(notes, [{ id: "old-ysolde", name: "Ysolde", aliases: ["ysolde varn"] }], () => "x");
    const y = plan.planned.find((p) => p.name === "Ysolde Varn")!;
    expect(y.duplicateOf).toBe("old-ysolde");
    expect(y.id).toBe("old-ysolde");
  });

  it("splits a Google Doc export by headings", () => {
    const doc = { path: "Campaign bible.md", text: "Intro line\n\n# People\n## Ysolde Varn\nHarbormaster.\n## Brann Kettle\nInnkeeper.\n# Places\nAll the places." };
    expect(splitByHeadings(doc).map((f) => f.path)).toEqual([
      "Campaign bible.md#People", "Campaign bible.md#Ysolde Varn", "Campaign bible.md#Brann Kettle", "Campaign bible.md#Places",
    ]);
    const { notes } = parseVault([doc], { splitHeadings: true });
    expect(notes.map((n) => `${n.name}:${n.summary}`)).toContain("Ysolde Varn:Harbormaster.");
    expect(firstParagraph("# Title\n\n> quote\n\nReal text here.")).toBe("Real text here.");
  });
});

import { describe, expect, it } from "vitest";
import { checkNames, citeText, cleanTranscript, pieces, recapMarkdown, resolveName, toProposals, type Extract, type GlossaryEntry } from "@/features/ai/transcript";

const glossary: GlossaryEntry[] = [
  { id: "v", name: "Varn the Blacksmith", type: "npc", aliases: [] },
  { id: "c", name: "The Ash Cult", type: "faction", aliases: ["the cult"] },
  { id: "h", name: "Hollowford", type: "location", aliases: [] },
  { id: "s", name: "The mayor funds the cult", type: "secret", aliases: ["Mayor's secret"] },
];

describe("cleanTranscript", () => {
  it("drops VTT headers, cue numbers and timestamps", () => {
    const vtt = "WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\n<v Carter>You enter Hollowford.\n\n2\n00:00:05.000 --> 00:00:07.000\n[00:05] Mira: I look for Varn.";
    expect(cleanTranscript(vtt)).toBe("You enter Hollowford.\n\nMira: I look for Varn.");
  });
});

describe("pieces", () => {
  it("numbers pieces and keeps all the words", () => {
    const text = Array.from({ length: 40 }, (_, i) => `Line ${i} of the session where things happen.`).join("\n");
    const ps = pieces(text, 300);
    expect(ps[0].ref).toBe("T1");
    expect(ps.length).toBeGreaterThan(4);
    expect(ps.every((p) => p.text.length <= 300)).toBe(true);
    expect(ps.map((p) => p.text).join(" ").split("Line").length - 1).toBe(40);
  });
  it("splits one long voice-memo paragraph on sentences", () => {
    const ps = pieces("The party rode north. ".repeat(100), 200);
    expect(ps.length).toBeGreaterThan(5);
  });
});

describe("name check (T-11.03.04)", () => {
  it("resolves exact names, aliases and first names", () => {
    expect(resolveName("Hollowford", glossary).entry?.id).toBe("h");
    expect(resolveName("the cult", glossary).entry?.id).toBe("c");
    expect(resolveName("Varn", glossary).entry?.id).toBe("v");
  });
  it("only guesses for speech-to-text typos", () => {
    const r = resolveName("Hollowfjord", glossary);
    expect(r.entry).toBeUndefined();
    expect(r.guess?.id).toBe("h");
  });
  it("leaves unknown names unresolved", () => {
    expect(resolveName("Brindle", glossary)).toEqual({ name: "Brindle" });
  });
});

const ps = pieces("Mira paid Varn back. The cult ambushed them at the mill. Brindle the ferryman joined. The mayor's secret came out.", 40);
const x: Extract = {
  recap: { where: "The party was in Hollowford.", happened: "They paid Varn and fought the cult.", now: "They are at the mill." },
  events: [{ kind: "combat", text: "The cult ambushed them.", names: ["the cult", "Hollowfjord"], cite: ["T2"] }],
  updates: [{ name: "Varn", text: "The party paid back the 50 gold.", cite: ["T1"] }, { name: "Grumbo", text: "Runs the mill.", cite: ["T2"] }],
  new_entries: [{ name: "Brindle", type: "npc", summary: "A ferryman who joined the party.", cite: ["T3"] }, { name: "Hollowford", type: "location", summary: "Has a mill.", cite: ["T2"] }],
  secrets_revealed: [{ name: "Mayor's secret", how: "The mayor admitted paying the cult.", cite: ["T4", "T99"] }],
  consequences: [{ text: "The cult will want revenge for the ambush.", cite: ["T2"] }],
};

describe("proposals (T-11.03.03)", () => {
  const out = toProposals(x, glossary, ps, "Session 5");
  it("turns updates on known names into additions with a transcript citation", () => {
    const v = out.find((p) => p.target_id === "v")!;
    expect(v.kind).toBe("addition");
    expect(v.body).toBe("Session 5: The party paid back the 50 gold.");
    expect(v.cite).toMatch(/^Transcript: \[T1\]/);
    expect(v.flag).toBeUndefined();
  });
  it("makes unknown names new entries, flagged", () => {
    const g = out.find((p) => p.name === "Grumbo")!;
    expect(g.kind).toBe("new");
    expect(g.flag).toMatch(/isn't in your lore/);
  });
  it("turns a 'new' entry that already exists into an addition", () => {
    expect(out.find((p) => p.target_id === "h")?.kind).toBe("addition");
    expect(out.find((p) => p.name === "Brindle")?.entity_type).toBe("npc");
  });
  it("adds revealed secrets and consequences", () => {
    expect(out.find((p) => p.group === "secret")?.target_id).toBe("s");
    expect(out.find((p) => p.group === "consequence")?.entity_type).toBe("consequence");
  });
  it("ignores refs that don't exist and caps citations at 500", () => {
    expect(citeText(["T4", "T99"], ps)).not.toMatch(/T99/);
    expect(citeText(["T1", "T2", "T3", "T4"], pieces("word ".repeat(2000), 300)).length).toBeLessThanOrEqual(500);
  });
  it("lists unresolved names first", () => {
    const names = checkNames(x, glossary);
    expect(names[0].entry).toBeUndefined();
    expect(names.find((n) => n.name === "Hollowfjord")?.guess?.id).toBe("h");
  });
});

describe("recap shape (T-11.03.02)", () => {
  it("uses the three-part template", () => {
    expect(recapMarkdown(x.recap)).toBe("**Where we were.** The party was in Hollowford.\n\n**What happened.** They paid Varn and fought the cult.\n\n**Where we are now.** They are at the mill.");
  });
});

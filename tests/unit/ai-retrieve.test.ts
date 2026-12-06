import { describe, expect, it } from "vitest";
import { buildPassages, chunk, rank, resolveCitations, words, type SourceEntity } from "@/features/ai/retrieve";

const ent = (o: Partial<SourceEntity> & { id: string; name: string }): SourceEntity => ({
  type: "npc", aliases: [], tags: [], summary: "", status: "active", fields: {}, md: "", secret: "", visibility: "dm", ...o,
});

const world = {
  entities: [
    ent({ id: "e1", name: "Varn the Blacksmith", summary: "Smith in Hollowford", md: "Varn forges blades for the town guard.", secret: "Varn owes the Ash Cult a debt.", visibility: "players" }),
    ent({ id: "e2", name: "The Ash Cult", type: "faction", md: "A secret order that worships the dead sun.", visibility: "dm" }),
    ent({ id: "e3", name: "Hollowford", type: "place", md: "A mining town.", visibility: "public" }),
  ],
  sessions: [{ id: "s1", number: 4, title: "Smoke", recap: "The party met Varn, who warned them the cult watches the mine.", in_world_date: "", play_date: "2026-11-20" }],
  events: [{ id: "v1", session_id: "s1", kind: "reveal", text: "Varn said the cult pays him in silver.", entity_id: "e1" }],
};

describe("words", () => {
  it("drops stop words and possessives", () => {
    expect(words("What did the blacksmith's cult say?")).toEqual(["blacksmith", "cult"]);
  });
});

describe("chunk", () => {
  it("keeps short text whole and splits long text by paragraph", () => {
    expect(chunk("short")).toEqual(["short"]);
    const long = Array.from({ length: 5 }, (_, i) => `Para ${i} `.repeat(60)).join("\n\n");
    const parts = chunk(long, 1000);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 1000)).toBe(true);
  });
});

describe("buildPassages", () => {
  it("gives the DM entries, DM notes, recaps and logs", () => {
    const p = buildPassages(world, "dm");
    expect(p.some((x) => x.text.includes("owes the Ash Cult"))).toBe(true);
    expect(p.some((x) => x.kind === "session")).toBe(true);
    expect(p.some((x) => x.kind === "event" && x.text.includes("about Varn the Blacksmith"))).toBe(true);
  });
  it("never gives players DM-only entries, secrets or session logs", () => {
    const p = buildPassages(world, "player");
    const all = p.map((x) => x.text).join("\n");
    expect(all).not.toContain("Ash Cult a debt");
    expect(all).not.toContain("dead sun");
    expect(all).not.toContain("silver");
    expect(p.map((x) => x.id).sort()).toEqual(["e1", "e3"]);
  });
});

describe("rank", () => {
  it("puts the passages about the asked names first", () => {
    const top = rank(buildPassages(world, "dm"), "What did the blacksmith say about the cult?");
    expect(top.length).toBeGreaterThan(0);
    expect(top.slice(0, 3).map((x) => x.id)).toContain("e1");
    expect(top.some((x) => x.id === "v1")).toBe(true);
    expect(top.some((x) => x.id === "e3")).toBe(false);
  });
  it("returns nothing for a question with no real words", () => {
    expect(rank(buildPassages(world, "dm"), "what is it?")).toEqual([]);
  });
  it("respects the size budget", () => {
    const top = rank(buildPassages(world, "dm"), "varn cult", 120);
    expect(top.reduce((n, p) => n + p.text.length, 0)).toBeLessThanOrEqual(120);
  });
});

describe("resolveCitations", () => {
  it("drops refs the model made up and duplicates", () => {
    const sent = buildPassages(world, "dm").slice(0, 2);
    const out = resolveCitations([{ ref: sent[0].ref, quote: "a" }, { ref: "E99", quote: "b" }, { ref: sent[0].ref, quote: "c" }], sent);
    expect(out).toHaveLength(1);
    expect(out[0].passage.id).toBe(sent[0].id);
  });
});

import { describe, expect, it } from "vitest";
import { MAP_W, readScene, sceneText, writeScene } from "@/features/blocks/scene";
import { SAMPLE_SCENES } from "@/features/sample/scenes";
import { scenePrompt } from "@/features/blocks/scene-prompt";

describe("readScene", () => {
  it("reads the sample scenes whole", () => {
    const s = readScene(JSON.stringify(SAMPLE_SCENES["block-pell"]));
    expect(s.sections).toHaveLength(3);
    expect(s.sections[1].things.map((t) => t.name)).toEqual(["Old Pell", "Scrap of sea-green cloth"]);
    expect(s.sections[1].things[0]).toMatchObject({ kind: "npc", voice: expect.stringContaining("lad"), at: [120, 47] });
    expect(s.features.length).toBeGreaterThan(10);
  });
  it("is empty for missing or broken input", () => {
    expect(readScene(undefined).sections).toEqual([]);
    expect(readScene("{nope").sections).toEqual([]);
    expect(readScene("").features).toEqual([]);
  });
  it("drops bad parts and clamps positions", () => {
    const s = readScene({
      ground: "lava",
      features: [{ k: "tree", x: 999, y: -5, w: 0, h: 0, r: -15 }, { k: "dragon", x: 1, y: 1, w: 1, h: 1, r: 0 }],
      sections: [{ name: "A", x: 10, y: 10, seen: "x", things: [{ kind: "npc", name: "", who: "" }, { kind: "weird", name: "Box", who: "a box", lines: ["", " hi "], id: "not-a-uuid" }] }, { name: "", seen: "", things: [] }],
    });
    expect(s.ground).toBe("grass");
    expect(s.features).toEqual([{ k: "tree", x: MAP_W, y: 0, w: 14, h: 14, r: 345 }]);
    expect(s.sections).toHaveLength(1);
    expect(s.sections[0].things).toEqual([{ kind: "object", name: "Box", who: "a box", lines: ["hi"] }]);
  });
  it("writes nothing for an empty scene and round-trips a full one", () => {
    expect(writeScene({ ground: "grass", features: [], sections: [] })).toBe("");
    const full = SAMPLE_SCENES["block-chapel"];
    expect(readScene(writeScene(full))).toEqual(readScene(full));
  });
  it("turns sections into text for the AI", () => {
    expect(sceneText(SAMPLE_SCENES["block-pell"])).toContain("2. Pell's eel stall:");
    expect(sceneText(SAMPLE_SCENES["block-pell"])).toContain("- Old Pell (NPC)");
  });
});

describe("scenePrompt", () => {
  it("tells the AI the map size, the kinds and to keep secrets out of what players see", () => {
    const { system, prompt } = scenePrompt({ name: "Squeeze Old Pell", summary: "", known: { "Read aloud": "Old Pell guts an eel." }, people: ["Old Pell"], related: "" });
    expect(system).toContain("240 wide and 100 tall");
    expect(system).toContain("market stall");
    expect(system).toMatch(/Never put a secret/);
    expect(prompt).toContain("Old Pell guts an eel.");
    expect(prompt).toContain("<campaign_people>");
  });
});

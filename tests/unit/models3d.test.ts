import { describe, expect, it } from "vitest";
import { buildBrief, colorRows, materialRows, slug, surfaceFor } from "@/features/models3d/brief";
import { cleanAnswers, kindForEntry, missingToSend, readiness } from "@/features/models3d/catalog";
import { entryContext } from "@/features/models3d/prefill";

const orrin = {
  use: "both",
  print_scale: "32-mm",
  oneline: "A weathered smuggler captain with a lopsided grin",
  must: "The open brass compass in his right hand\nRelaxed slouch",
  materials: "Coat: wool, salt-crusted hem\nButtons: brass, tarnished\nCutlass - pitted steel",
  colors: "#1f2a44 coat\n#a57c3b buttons and compass\nnot a colour",
  outfit: "Linen shirt\nOxblood waistcoat",
  avoid: "No hat",
  level: "hero",
};

describe("kindForEntry", () => {
  it("maps entry types to kinds", () => {
    expect(kindForEntry("npc")).toBe("character");
    expect(kindForEntry("pc")).toBe("character");
    expect(kindForEntry("creature")).toBe("creature");
    expect(kindForEntry("item")).toBe("artifact");
    expect(kindForEntry("location", "The Sunken Chapel")).toBe("building");
    expect(kindForEntry("location", "Lanternrock Lighthouse")).toBe("building");
    expect(kindForEntry("location", "The Saltmarch")).toBe("place");
  });
});

describe("cleanAnswers", () => {
  it("keeps known string keys for the kind only", () => {
    const a = cleanAnswers({ oneline: " hi ", face: "scar", footprint: "round", evil: "x", must: 3 }, "character");
    expect(a).toEqual({ oneline: "hi", face: "scar" });
  });
  it("survives junk", () => {
    expect(cleanAnswers(null, "place")).toEqual({});
    expect(cleanAnswers([1, 2], "place")).toEqual({});
  });
});

describe("readiness", () => {
  it("scores empty as too thin and a full quick pass as buildable", () => {
    expect(readiness("character", {}).score).toBe(0);
    const r = readiness("character", { use: "screen", oneline: "x", must: "y" });
    expect(r.score).toBe(40);
    expect(r.label).toBe("Buildable");
  });
  it("counts the print scale only when printing", () => {
    expect(readiness("artifact", { use: "screen", oneline: "x", must: "y" }).score).toBe(40);
    expect(readiness("artifact", { use: "print", oneline: "x", must: "y" }).score).toBeLessThan(40);
  });
});

describe("missingToSend", () => {
  it("needs a use and a line", () => {
    expect(missingToSend({})).toMatch(/what it's for/);
    expect(missingToSend({ use: "screen" })).toMatch(/one line/);
    expect(missingToSend({ use: "screen", must: "x" })).toBeNull();
  });
});

describe("brief helpers", () => {
  it("slugs names", () => {
    expect(slug("Captain Orrin Galt")).toBe("captain-orrin-galt");
    expect(slug("Galt's Compass!")).toBe("galt-s-compass");
    expect(slug("???")).toBe("model");
  });
  it("splits materials and guesses a surface", () => {
    const rows = materialRows(orrin);
    expect(rows[0]).toMatchObject({ part: "Coat", material: "wool, salt-crusted hem", hint: { surface: "cloth" } });
    expect(rows[1].hint).toMatchObject({ surface: "brass", metal: 1 });
    expect(rows[2]).toMatchObject({ part: "Cutlass", hint: { surface: "steel" } });
    expect(surfaceFor("moonlight")).toBeNull();
  });
  it("reads colour lines with a hex only", () => {
    expect(colorRows(orrin)).toEqual([
      { hex: "#1f2a44", where: "coat" },
      { hex: "#a57c3b", where: "buttons and compass" },
    ]);
  });
});

describe("buildBrief", () => {
  const input = { name: "Captain Orrin Galt", kind: "character" as const, answers: orrin, worldName: "The Saltmarch", requestedBy: "Jess", hidden: "A map in the compass lid", picture: "w1/p.webp" };
  it("writes the spec sheet, build plan, checks and data block", () => {
    const b = buildBrief(input);
    expect(b).toContain("# 3D brief: Captain Orrin Galt");
    expect(b).toContain("For: screen renders + 32 mm print · Detail level: Hero");
    expect(b).toContain("image-to-3D for the body");
    expect(b).toContain("1. Linen shirt");
    expect(b).toContain("| Buttons | brass, tarnished | brass, roughness 0.35, metal 1 |");
    expect(b).toContain("close-up: The open brass compass in his right hand");
    expect(b).toContain("on a 25 mm round base");
    expect(b).toContain("Documents/D&D/3D requests/captain-orrin-galt/");
    expect(b).toContain("assets/w1/p.webp");
    const json = JSON.parse(b.match(/```json\n(.+)\n```/)![1]);
    expect(json).toMatchObject({ kind: "character", use: ["screen", "print"], print_scale_mm: 32, detail: "hero", web_glb_max_mb: 15 });
  });
  it("includes hidden details for the DM and never for players", () => {
    expect(buildBrief(input)).toContain("A map in the compass lid");
    expect(buildBrief(input, { forPlayer: true })).not.toContain("A map in the compass lid");
  });
  it("builds hard objects by hand and skips print checks for screen only", () => {
    const b = buildBrief({ name: "Lanternrock Lighthouse", kind: "building", answers: { use: "screen", oneline: "A lighthouse", inside: "ground" } });
    expect(b).toContain("modelled by hand");
    expect(b).toContain("Poly Haven");
    expect(b).toContain("ground floor inside");
    expect(b).not.toContain("watertight");
  });
});

describe("entryContext", () => {
  it("takes public look fields and skips DM ones", () => {
    const c = entryContext({ type: "npc", name: "Orrin", summary: "Smuggler captain.", fields: { role: "Smuggler", like: "Han Solo with a hangover", secret: "x", pressure: "runs" } });
    expect(c).toEqual([
      { label: "Summary", text: "Smuggler captain." },
      { label: "Role", text: "Smuggler" },
      { label: "Plays like", text: "Han Solo with a hangover" },
    ]);
  });
});

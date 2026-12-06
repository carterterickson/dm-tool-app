// Tie labels sit beside their lines, clear of dots, names and each other (note #180).
import { describe, expect, it } from "vitest";
import { placeLabels, wrapLabel } from "@/features/lore/relations";

const hit = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("tie labels", () => {
  it("wraps long labels to two lines", () => {
    expect(wrapLabel("she saved his life in a shipwreck off the Saltmarch coast")).toEqual(["she saved his life in a", "shipwreck off the…"]);
    expect(wrapLabel("rival")).toEqual(["rival"]);
  });

  it("keeps chips off the dots, the names and each other", () => {
    const wren = { x: 500, y: 350, name: "Wren Talloway" };
    const others = [
      { x: 500, y: 150, name: "Seraphine Vold" },
      { x: 620, y: 170, name: "Brannoc Ashby" },
      { x: 560, y: 480, name: "Captain Orrin Galt" },
      { x: 300, y: 350, name: "Mara Vey" },
    ];
    const ties = others.map((o, i) => ({ a: wren, b: o, text: ["partners in a card scam", "she saved his life in a storm", "owes her a favor", "rival"][i] }));
    const chips = placeLabels(ties, [wren, ...others], ties);
    expect(chips).toHaveLength(4);
    for (const c of chips) {
      for (const n of [wren, ...others]) expect(hit(c, { x: n.x - 18, y: n.y - 18, w: 36, h: 36 })).toBe(false);
      for (const d of chips) if (d !== c) expect(hit(c, d)).toBe(false);
      expect(c.lines.length).toBeGreaterThan(0);
    }
  });
});

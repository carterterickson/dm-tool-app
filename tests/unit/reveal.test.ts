import { describe, expect, it } from "vitest";
import { revealAudience } from "@/features/cockpit/reveal";

const pcs = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Ash" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Bree" },
  { id: "33333333-3333-4333-8333-333333333333", name: "Cato" },
];

describe("revealAudience", () => {
  it("treats nobody or everybody ticked as the whole party", () => {
    expect(revealAudience(pcs, []).to).toBe("the party");
    expect(revealAudience(pcs, pcs.map((p) => p.id)).to).toBe("the party");
    expect(revealAudience(pcs, []).pcIds).toHaveLength(3);
  });
  it("names the PCs who learned it and links them in the log", () => {
    const r = revealAudience(pcs, [pcs[0].id, pcs[2].id]);
    expect(r.to).toBe("Ash and Cato");
    expect(r.pcIds).toEqual([pcs[0].id, pcs[2].id]);
    expect(r.text).toBe(`@[Ash](${pcs[0].id}) and @[Cato](${pcs[2].id})`);
  });
  it("handles a single PC", () => {
    expect(revealAudience(pcs, [pcs[1].id]).to).toBe("Bree");
  });
});

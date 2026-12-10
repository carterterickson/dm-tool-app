// Where saved AI options are kept (review #500).
import { describe, expect, it } from "vitest";
import { bankSpot, sameOption } from "@/features/ai/option-bank-key";

describe("bankSpot", () => {
  it("is the same for the same ask, whatever the spacing or case", () => {
    expect(bankSpot({ kind: "Random table", name: "Market Stalls", ask: [{ key: "entries" }] }, "entries")).toBe(bankSpot({ kind: "random  table", name: "market stalls ", ask: [{ key: "entries" }] }, "entries"));
  });
  it("a caller's bank key wins, so arcs are kept per PC, field and arc type", () => {
    const a = bankSpot({ kind: "PC arc", name: "Wren", bank: "arc:pc1:obstacle:seeking", ask: [{ key: "obstacle" }] }, "obstacle");
    const b = bankSpot({ kind: "different words", name: "Wren Talloway", bank: "arc:pc1:obstacle:seeking", ask: [{ key: "obstacle" }] }, "obstacle");
    expect(a).toBe(b);
    expect(bankSpot({ kind: "x", bank: "arc:pc1:obstacle:destroying", ask: [{ key: "obstacle" }] }, "obstacle")).not.toBe(a);
  });
  it("sameOption ignores case and spacing", () => {
    expect(sameOption("A  storm ", "a storm")).toBe(true);
    expect(sameOption("A storm", "A storm!")).toBe(false);
  });
});

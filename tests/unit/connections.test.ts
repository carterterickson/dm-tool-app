import { describe, expect, it } from "vitest";
import { CONNECTIONS, connectionFor, customLabels } from "@/features/lore/connections";

describe("connections (review #105)", () => {
  it("offers 15 standard connections, each with a reverse", () => {
    expect(CONNECTIONS).toHaveLength(15);
    for (const c of CONNECTIONS) expect(c.reverse).not.toBe("");
  });
  it("uses the standard reverse and kind when a label matches, ignoring case and spaces", () => {
    expect(connectionFor("  Is Ruled  By ")).toEqual({ label: "is ruled by", reverse: "rules", kind: "allegiance" });
  });
  it("makes a custom connection for anything else", () => {
    expect(connectionFor("mentor")).toMatchObject({ label: "mentor", reverse: "student", kind: "mentorship" });
  });
  it("lists earlier custom labels once, A to Z, leaving out standard ones and their reverses", () => {
    expect(customLabels(["hides in", "contains", "Rules", "Hides in", "", "guards"])).toEqual(["guards", "hides in"]);
  });
});

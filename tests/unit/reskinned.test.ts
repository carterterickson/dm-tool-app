import { describe, expect, it } from "vitest";
import { reskinned } from "@/features/cockpit/run-blocks";

const block = { id: "b2", name: "Mill gate", fields: { read_aloud: "Old gate text.", goal: "Pay the toll" } as Record<string, string | undefined> };

describe("reskinned (Up next and the current block, Codex on #527)", () => {
  it("shows a reskinned block's name and read-aloud, keeping its other fields", () => {
    const r = reskinned(block, { b2: { name: "North gate", read_aloud: "New gate text.", npc_lines: "" } });
    expect(r.name).toBe("North gate");
    expect(r.fields.read_aloud).toBe("New gate text.");
    expect(r.fields.goal).toBe("Pay the toll");
  });
  it("leaves a block without a reskin as it is", () => {
    expect(reskinned(block, {})).toBe(block);
  });
});

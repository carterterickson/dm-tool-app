import { describe, expect, it } from "vitest";
import { buildRoleplay } from "@/features/cockpit/roleplay";

describe("NPC roleplay cards (F-05.08)", () => {
  it("merges player-safe and DM-only fields and lists unrevealed secrets about the NPC", () => {
    const npcs = [
      { id: "n1", name: "Ysolde", type: "npc", fields: { pronounce: "ee-SOLD", voice: "Clipped" }, entity_secrets: [{ body: { fields: { says: "- Papers first\nFire? What fire?\n", pressure: "Calls the watch", secret: "Set the fire" } } }] },
      { id: "n2", name: "Nobody", type: "npc", fields: {}, entity_secrets: null },
    ];
    const secrets = [
      { id: "s1", name: "She set the fire", type: "secret", status: "unrevealed", fields: { about: "n1" } },
      { id: "s2", name: "Old news", type: "secret", status: "revealed", fields: { about: "n1" } },
      { id: "t1", name: "A thread", type: "thread", status: "open", fields: { about: "n1" } },
    ];
    const rp = buildRoleplay(npcs, secrets);
    expect(Object.keys(rp)).toEqual(["n1"]);
    expect(rp.n1).toMatchObject({ pronounce: "ee-SOLD", voice: "Clipped", says: ["Papers first", "Fire? What fire?"], pressure: "Calls the watch", secret: "Set the fire" });
    expect(rp.n1.knows).toEqual([{ id: "s1", name: "She set the fire" }]);
  });
});

describe("attitude (T-05.08.02)", () => {
  it("moves one step and stops at the ends; unset counts as neutral", async () => {
    const { shiftAttitude } = await import("@/features/cockpit/roleplay");
    expect(shiftAttitude("wary", 1)).toBe("neutral");
    expect(shiftAttitude("", -1)).toBe("wary");
    expect(shiftAttitude("hostile", -1)).toBe("hostile");
    expect(shiftAttitude("allied", 1)).toBe("allied");
  });
});

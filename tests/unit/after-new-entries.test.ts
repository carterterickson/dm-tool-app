import { describe, expect, it } from "vitest";
import { describe as card, newEntries, newEntryKey, readAfter, type Update } from "@/features/after/after";

describe("New in the world (usage test pick, Dec 10)", () => {
  const vael: Update = { key: newEntryKey("npc", "Brother Vael"), kind: "new_entry", name: "Brother Vael", type: "npc", summary: "A mill priest." };
  it("keys one entry per type and name", () => {
    expect(newEntryKey("npc", "  Brother Vael! ")).toBe("new:npc:brother-vael");
  });
  it("lists only names the wiki doesn't have", () => {
    const thread: Update = { key: "thread:x", kind: "thread", name: "Who?", why: "" };
    expect(newEntries([vael, thread], [])).toEqual([vael]);
    expect(newEntries([vael], ["brother vael"])).toEqual([]);
  });
  it("survives a save and drops unknown types", () => {
    const after = readAfter({ extra: [vael, { ...vael, key: "new:x:y", type: "dragon" }] });
    expect(after.extra).toEqual([vael]);
    expect(card(vael)).toMatchObject({ label: "New NPC", title: "Brother Vael", accept: "Add" });
  });
});

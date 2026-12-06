import { describe, expect, it } from "vitest";
import { seeded } from "@/lib/dice";
import { cardLine, fillDraft, pickDraft, rankNpcs, wantPhrase } from "@/features/sessions/npc-cards";

const npc = (id: string, name: string, fields: Record<string, string> = {}) => ({ id, name, summary: "", fields });

describe("prep NPC cards", () => {
  it("suggests NPCs from recent sessions, plans and story weight, with why", () => {
    const rows = rankNpcs({
      npcs: [npc("a", "Aldo"), npc("b", "Bree", { want: "Her boat back", voice: "Slow", like: "A tired soldier" }), npc("c", "Cass"), npc("d", "Dov")],
      recent: [{ number: 7, ids: ["b"] }, { number: 6, ids: ["c"] }],
      planned: new Set(["c"]),
      plotLinks: new Map([["d", ["The missing ledger"]]]),
      weight: new Map([["b", 9]]),
    });
    expect(rows.map((r) => r.name)).toEqual(["Bree", "Cass", "Dov", "Aldo"]);
    expect(rows[0].reasons).toEqual(["In last session (7)", "Big part of the story (9 mentions)"]);
    expect(rows[1].reasons).toEqual(["In session 6", "In your prep"]);
    expect(rows[2].reasons).toEqual(["In your plans: The missing ledger"]);
    expect(rows[3].reasons).toEqual([]);
    expect(rows[0].want).toBe("Her boat back");
    expect(rows[0].voice).toBe("Slow; A tired soldier");
  });

  it("drafts lines from the want, yes and no, and keeps the picks when the want changes", () => {
    expect(wantPhrase("I just want my boat back.")).toBe("my boat back");
    const picks = pickDraft(seeded(3));
    const a = fillDraft({ want: "the ledger", yes: "you pay up front", no: "you threaten them" }, picks);
    expect(a.replies.split("\n")).toHaveLength(3);
    expect(a.replies).toMatch(/^If they threaten them: /);
    expect(a.replies).toContain("If they pay up front");
    const b = fillDraft({ want: "a ship", yes: "", no: "" }, picks);
    expect(b.opening).toBe(a.opening);
    expect(b.replies.split("\n")).toHaveLength(3);
  });

  it("turns a card into one checklist line in the step's shape", () => {
    const line = cardLine({ id: "x1", name: "Bree", want: "My boat back", yes: "you pay", no: "you lie", voice: "Slow", opening: "Shut the door.", replies: "If they lie: \"No.\"", moment: "I'd do it again." });
    expect(line).toBe('**NPC:** @[Bree](x1) · Wants: "My boat back" · Yes if: you pay · No if: you lie · Voice: Slow · Opening line: "Shut the door." · If they lie: "No." · Big moment: "I\'d do it again."');
  });
});

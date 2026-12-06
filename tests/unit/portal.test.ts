import { describe, expect, it } from "vitest";
import { matchNotes, whoAndWhere } from "@/features/players/portal";
import type { WikiRow } from "@/lib/supabase/types-players";

const row = (id: string, type: string, updated_at: string, revealed_at: string | null = null) =>
  ({ id, type, name: id, summary: "", aliases: [], tags: [], status: "", body: {}, fields: {}, parent_id: null, campaign_id: null, tier: "full", updated_at, revealed_at }) as WikiRow;

describe("whoAndWhere", () => {
  const rows = [
    row("old-npc", "npc", "2026-10-01"),
    row("new-npc", "npc", "2026-11-01", "2026-11-28"),
    row("mill", "place", "2026-11-20"),
    row("port", "place", "2026-11-25"),
    row("sword", "item", "2026-11-30"),
  ];
  it("puts the current place first and lists recent people and other places", () => {
    const w = whoAndWhere(rows, "mill");
    expect(w.here?.id).toBe("mill");
    expect(w.people.map((r) => r.id)).toEqual(["new-npc", "old-npc"]);
    expect(w.places.map((r) => r.id)).toEqual(["port"]);
  });
  it("hides a current place the player can't see", () => {
    expect(whoAndWhere(rows, "secret-lair").here).toBeNull();
  });
});

describe("matchNotes", () => {
  it("matches title or body and ignores an empty search", () => {
    const notes = [{ title: "Ask Brann", body: "about the sigil" }, { title: "Loot", body: "40 gp" }];
    expect(matchNotes(notes, "SIGIL")).toHaveLength(1);
    expect(matchNotes(notes, " ")).toEqual([]);
  });
});

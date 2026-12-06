import { describe, expect, it } from "vitest";
import { appendAddition, counts, creditLine, inboxOrder, isPitchType, mergeTags, newEntity, summaryOf, withComments, type Proposal } from "@/features/proposals/proposals";
import type { ProposalRow } from "@/lib/supabase/types-proposals";

const row = (extra: Partial<ProposalRow> = {}): ProposalRow => ({
  id: "p1", campaign_id: "c", source: "player", author_id: "u", author_name: "Jo", kind: "new", target_id: null,
  entity_type: "lore", name: "The Drowned Bell", body: "A bell rings under the bay. Nobody finds it.", cite: "", session_id: null,
  confidence: null, status: "pending", result_id: null, decided_at: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z", ...extra,
});
const prop = (extra: Partial<ProposalRow> = {}): Proposal => ({ ...row(extra), comments: [] });

describe("proposals", () => {
  it("turns an approved pitch into a credited, tagged entry", () => {
    const e = newEntity(row(), "approved");
    expect(e).toMatchObject({ type: "lore", name: "The Drowned Bell", summary: "A bell rings under the bay.", tags: ["player-authored"] });
    expect(e.md).toBe("A bell rings under the bay. Nobody finds it.\n\n_Pitched by Jo._");
  });

  it("uses the DM's edits and marks rumors", () => {
    const e = newEntity(row(), "belief", { name: "Bell of Duskport", type: "location", body: "Edited." });
    expect(e).toMatchObject({ type: "location", name: "Bell of Duskport", tags: ["player-authored", "rumor"] });
    expect(e.md).toContain("_Rumor, told by Jo. It may not be true._");
  });

  it("does not tag transcript proposals as player-authored", () => {
    expect(newEntity(row({ source: "transcript" }), "approved").tags).toEqual([]);
    expect(creditLine(row({ source: "ai" }), "approved", "new")).toBe("_Pitched by assistant._");
  });

  it("appends an addition under the existing text, quoted when it is a rumor", () => {
    const p = row({ kind: "addition", body: "Line one\nLine two" });
    expect(appendAddition("Old text.\n", p, "approved")).toBe("Old text.\n\nLine one\nLine two\n\n_Added by Jo._");
    expect(appendAddition("", p, "belief")).toBe("> Line one\n> Line two\n\n_Rumor, told by Jo. It may not be true._");
    expect(mergeTags(["port", "player-authored"], p, "belief")).toEqual(["port", "player-authored", "rumor"]);
  });

  it("orders the inbox: waiting oldest first, decided newest first, filtered by source", () => {
    const list = [
      prop({ id: "a", created_at: "2026-12-03" }),
      prop({ id: "b", created_at: "2026-12-01", status: "changes" }),
      prop({ id: "c", status: "approved", decided_at: "2026-12-02" }),
      prop({ id: "d", status: "rejected", decided_at: "2026-12-04" }),
      prop({ id: "e", source: "transcript", created_at: "2026-12-02" }),
    ];
    const all = inboxOrder(list);
    expect(all.open.map((p) => p.id)).toEqual(["b", "e", "a"]);
    expect(all.done.map((p) => p.id)).toEqual(["d", "c"]);
    expect(inboxOrder(list, "transcript").open.map((p) => p.id)).toEqual(["e"]);
    expect(counts(list)).toMatchObject({ all: 2, player: 1, transcript: 1 });
  });

  it("joins comments, target names and session numbers", () => {
    const [p] = withComments([row({ target_id: "t", session_id: "s" })], [
      { id: "2", proposal_id: "p1", campaign_id: "c", author_id: null, author_name: "DM", body: "later", created_at: "2026-12-02" },
      { id: "1", proposal_id: "p1", campaign_id: "c", author_id: null, author_name: "DM", body: "first", created_at: "2026-12-01" },
      { id: "3", proposal_id: "other", campaign_id: "c", author_id: null, author_name: "DM", body: "x", created_at: "2026-12-01" },
    ], { names: { t: "Tide Guild" }, sessions: { s: 5 } });
    expect(p.comments.map((c) => c.body)).toEqual(["first", "later"]);
    expect(p).toMatchObject({ targetName: "Tide Guild", sessionNumber: 5 });
  });

  it("limits what players can pitch and summarizes the first sentence", () => {
    expect(isPitchType("npc")).toBe(true);
    expect(isPitchType("secret")).toBe(false);
    expect(summaryOf("**Bold** start! More.")).toBe("Bold start!");
  });
});

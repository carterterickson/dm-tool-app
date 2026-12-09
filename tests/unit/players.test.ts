import { describe, expect, it } from "vitest";
import { GLOSSARY, readStats, roleplayCard, slotLine, turnCard } from "@/features/players/aids";
import { turnLeft } from "@/features/players/turn-board";
import {
  groupByType,
  hideUnknownMentions,
  inviteState,
  playerResolver,
  questLog,
  recentlyLearned,
  type WikiRow,
} from "@/features/players/wiki";

const C = "00000000-0000-4000-8000-000000000002";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, name: string, type: string, extra: Partial<WikiRow> = {}): WikiRow => ({
  id: id(n), type, name, summary: "", aliases: [], tags: [], status: "", body: {}, fields: {},
  parent_id: null, campaign_id: null, tier: "full", updated_at: "2026-11-01T00:00:00Z", revealed_at: null, ...extra,
});

describe("turn card", () => {
  it("lists the core actions and the class extras for the level", () => {
    const rogue1 = turnCard({ class: "Rogue", level: "1" });
    expect(rogue1.action.map((a) => a.name)).toContain("Dodge");
    expect(rogue1.bonus.map((a) => a.name)).not.toContain("Cunning Action");
    const rogue5 = turnCard({ class: "rogue", level: "5", speed: "35" });
    expect(rogue5.bonus.map((a) => a.name)).toContain("Cunning Action");
    expect(rogue5.reaction.map((a) => a.name)).toContain("Uncanny Dodge");
    expect(rogue5.movement).toContain("35 ft");
  });
  it("adds the bonus-action spell rule for casters", () => {
    expect(turnCard({ class: "Cleric", level: "3" }).bonus.some((b) => b.name === "Bonus-action spell")).toBe(true);
    expect(turnCard({ class: "Fighter", level: "3" }).bonus.some((b) => b.name === "Bonus-action spell")).toBe(false);
  });
});

describe("stats", () => {
  it("reads only known keys and valid slots", () => {
    const s = readStats({ class: "Wizard", ac: 12, junk: "x", slots: { "1": 4, "2": "2", "10": 1, "3": "" } });
    expect(s).toEqual({ class: "Wizard", ac: "12", slots: { "1": "4", "2": "2" } });
    expect(slotLine(s.slots)).toBe("4 × level 1, 2 × level 2");
    expect(readStats(null)).toEqual({});
  });
});

describe("roleplay card", () => {
  it("uses want and fear, gives three lines, and is stable for a seed", () => {
    const a = roleplayCard({ name: "Mira", want: "Find my sister.", fear: "Fire" }, "s5");
    const b = roleplayCard({ name: "Mira", want: "Find my sister.", fear: "Fire" }, "s5");
    expect(a).toEqual(b);
    expect(a.lines).toHaveLength(3);
    expect(a.lines[0]).toContain("find my sister");
    expect(a.lines[1]).toContain("fire");
  });
  it("falls back to prompts when the sheet is empty", () => {
    const c = roleplayCard({ name: "Rook" }, "x");
    expect(c.lines).toHaveLength(3);
    expect(new Set(c.lines).size).toBe(3);
    expect(c.want).toMatch(/Not written yet/);
  });
  it("has a glossary with examples", () => {
    expect(GLOSSARY.length).toBeGreaterThan(15);
    expect(GLOSSARY.every((g) => g.example.length > 0)).toBe(true);
  });
});

describe("player wiki", () => {
  const rows = [
    row(1, "Duskport", "location"),
    row(2, "Ysolde", "npc", { revealed_at: "2026-11-20T00:00:00Z" }),
    row(3, "Brann", "npc"),
    row(4, "Who burned the mill?", "thread", { status: "hot", campaign_id: C }),
    row(5, "Old debt", "thread", { status: "dropped", campaign_id: C }),
    row(6, "Ledger", "thread", { status: "resolved", campaign_id: C }),
    row(7, "Rook", "pc", { campaign_id: C }),
  ];
  it("groups lore by type without story or PCs", () => {
    const g = groupByType(rows);
    expect(g.map(([t]) => t)).toEqual(["npc", "location"]);
    expect(g[0][1].map((r) => r.name)).toEqual(["Brann", "Ysolde"]);
  });
  it("shows reveals since the last session as new", () => {
    const r = recentlyLearned(rows, "2026-11-15T00:00:00Z");
    expect(r.map((x) => [x.row.name, x.kind])).toEqual([["Ysolde", "new"]]);
  });
  it("orders the quest log and hides dropped threads", () => {
    expect(questLog(rows).map((r) => r.name)).toEqual(["Who burned the mill?", "Ledger"]);
  });
  it("links only visible pages; hidden mentions become plain names", () => {
    const resolve = playerResolver(C, rows);
    expect(resolve(id(2))?.href).toBe(`/play/${C}/wiki/${id(2)}`);
    expect(resolve(id(99))).toBeUndefined();
    const md = `Met @[Ysolde](${id(2)}) and @[The Villain](${id(99)}).`;
    expect(hideUnknownMentions(md, new Set([id(2)]))).toBe(`Met @[Ysolde](${id(2)}) and The Villain.`);
  });
});

describe("invites", () => {
  const base = { revoked_at: null, expires_at: "2026-12-10T00:00:00Z", uses: 0, max_uses: null };
  const now = Date.parse("2026-12-02T00:00:00Z");
  it("knows active, expired, revoked and used up", () => {
    expect(inviteState(base, now)).toBe("active");
    expect(inviteState({ ...base, expires_at: "2026-12-01T00:00:00Z" }, now)).toBe("expired");
    expect(inviteState({ ...base, revoked_at: "2026-12-01T00:00:00Z" }, now)).toBe("revoked");
    expect(inviteState({ ...base, uses: 6, max_uses: 6 }, now)).toBe("used up");
  });
});

describe("turn tracker (issue #415)", () => {
  it("counts what's left after uses and extras; every option has a short hint", () => {
    const t = turnCard({ class: "Fighter", level: "2" });
    expect(t.uses).toEqual({ action: 1, bonus: 1, reaction: 1 });
    expect(t.free.find((o) => o.name === "Action Surge")?.grants).toEqual({ action: 1 });
    const s = { used: [{ budget: "action" as const, name: "Attack" }, { budget: "free" as const, name: "Action Surge" }], extra: { action: 1, bonus: 0, reaction: 0 }, moved: 0 };
    expect(turnLeft(t, s).left).toEqual({ action: 1, bonus: 1, reaction: 1 });
    for (const k of ["action", "bonus", "reaction", "free"] as const) for (const o of t[k]) expect(o.hint, o.name).toBeTruthy();
  });
});

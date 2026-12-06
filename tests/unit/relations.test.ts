import { describe, expect, it } from "vitest";
import { kindOf, layout, members, relationEdges, reverseLabel, type RelRow } from "@/features/lore/relations";

const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [A, B, C, F, G, ZZ] = [U(1), U(2), U(3), U(4), U(5), U(9)];
const NAMES: Record<string, string> = { [A]: "A", [B]: "B", [C]: "C", [F]: "F", [G]: "G" };
const row = (id: string, type: string, fields: Record<string, string> = {}): RelRow => ({ id, name: NAMES[id], type, fields });

describe("relationships (F-01.05)", () => {
  it("picks a preset from the words", () => {
    expect(kindOf("sister")).toBe("family");
    expect(kindOf("owes her 300 gp")).toBe("debt");
    expect(kindOf("old rival")).toBe("rivalry");
    expect(kindOf("mentor")).toBe("mentorship");
    expect(kindOf("met once")).toBe("other");
  });

  it("reads the other way", () => {
    expect(reverseLabel("mother — strict")).toBe("child");
    expect(reverseLabel("owes 300 gp")).toBe("is owed by");
    expect(reverseLabel("rival")).toBe("rival");
  });

  it("builds edges from relations, bonds, rivals, membership and leaders without duplicates", () => {
    const rows = [
      row(A, "npc", { relations: `@[B](${B}) sister\n@[Z](${ZZ}) ghost`, member_of: F, rank: "Captain" }),
      row(B, "pc", { relations: `@[A](${A}) sister`, bonds: `@[C](${C}) — sailed together` }),
      row(C, "pc"),
      row(F, "faction", { leader: C, rivals: `@[G](${G})` }),
      row(G, "faction"),
    ];
    const e = relationEdges(rows);
    expect(e.map((x) => `${NAMES[x.from]}-${NAMES[x.to]}:${x.kind}:${x.label}`).sort()).toEqual([
      "A-B:family:sister",
      "A-F:membership:member (Captain)",
      "B-C:allegiance:sailed together",
      "C-F:membership:leads",
      "F-G:rivalry:rival",
    ]);
    expect(members(F, rows)).toEqual([
      { id: C, name: "C", rank: "Leader" },
      { id: A, name: "A", rank: "Captain" },
    ]);
  });

  it("reverses extended family and one-way ties", () => {
    expect(reverseLabel("grandmother")).toBe("grandchild");
    expect(reverseLabel("grandson")).toBe("grandparent");
    expect(reverseLabel("aunt")).toBe("niece or nephew");
    expect(reverseLabel("nephew")).toBe("aunt or uncle");
    expect(reverseLabel("is owed by")).toBe("owes");
    expect(reverseLabel("led by")).toBe("leads");
    expect(reverseLabel("works for")).toBe("employs");
    expect(reverseLabel("has member")).toBe("member");
    expect(reverseLabel("sister")).toBe("sister");
    expect(reverseLabel("adoptive mother")).toBe("adopted child");
    expect(reverseLabel("foster father")).toBe("foster child");
    expect(reverseLabel("stepmother")).toBe("stepchild");
  });

  it("keeps a leader who is also a member", () => {
    const rows = [row(C, "npc", { member_of: F, rank: "Captain" }), row(F, "faction", { leader: C })];
    expect(relationEdges(rows).map((x) => x.label).sort()).toEqual(["leads", "member (Captain)"]);
  });

  it("adds table rows with their own reverse label and attitude", () => {
    const rows = [row(A, "npc", { relations: `@[B](${B}) owes him` }), row(B, "npc")];
    const t = (id: string, label: string) => ({ id, from_id: A, to_id: B, kind: "debt", label, reverse_label: "is owed", attitude: -2, note: "", since: "3 Thaw" });
    const e = relationEdges(rows, [t(U(7), "owes 300 gp"), t(U(8), "owes a favor")]);
    expect(e.map((x) => x.label)).toEqual(["owes 300 gp", "owes a favor", "owes him"]);
    expect(e[0]).toMatchObject({ source: "table", reverse: "is owed", attitude: -2, since: "3 Thaw" });
  });

  it("lays out nodes inside the box, deterministically", () => {
    const ids = ["a", "b", "c", "d"];
    const p = layout(ids, [{ from: "a", to: "b" }, { from: "b", to: "c" }]);
    expect(p).toHaveLength(4);
    for (const q of p) {
      expect(q.x).toBeGreaterThanOrEqual(150);
      expect(q.x).toBeLessThanOrEqual(850);
      expect(q.y).toBeGreaterThanOrEqual(60);
      expect(q.y).toBeLessThanOrEqual(640);
    }
    expect(layout(ids, [{ from: "a", to: "b" }])).toEqual(layout(ids, [{ from: "a", to: "b" }]));
  });
});

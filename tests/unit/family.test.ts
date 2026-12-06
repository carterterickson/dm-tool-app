import { describe, expect, it } from "vitest";
import { familyRel, familyTree } from "@/features/lore/family";
import { relationEdges, type RelRow } from "@/features/lore/relations";

const U = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const [MIRA, ILSE, MOM, DAD, KID, HUS, ORPHAN] = [1, 2, 3, 4, 5, 6, 7].map(U);
const names: Record<string, string> = { [MIRA]: "Mira", [ILSE]: "Ilse", [MOM]: "Vera", [DAD]: "Oskar", [KID]: "Pip", [HUS]: "Tomas", [ORPHAN]: "Wren" };
const m = (id: string) => `@[${names[id]}](${id})`;
const row = (id: string, relations = ""): RelRow => ({ id, name: names[id], type: "npc", fields: { relations } });

const rows = [
  row(MIRA, `${m(ILSE)} sister\n${m(MOM)} mother\n${m(KID)} adopted son\n${m(HUS)} husband`),
  row(ILSE),
  row(MOM, `${m(DAD)} husband`),
  row(DAD),
  row(KID),
  row(HUS),
  row(ORPHAN),
];

describe("family tree (T-01.05.04)", () => {
  it("reads only the head of a label", () => {
    expect(familyRel("husband — father of her children")).toMatchObject({ gen: 0, spouse: true });
    expect(familyRel("grandmother (on the mother's side)")).toMatchObject({ gen: -2 });
    expect(familyRel("stepmother")).toMatchObject({ gen: -1, parent: true });
    expect(familyRel("stepson")).toMatchObject({ gen: 1, child: true });
    const ids = ["00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2"];
    const rows: RelRow[] = [
      { id: ids[0], name: "Kid", type: "npc", fields: { relations: `@[Step](${ids[1]}) stepmother` } },
      { id: ids[1], name: "Step", type: "npc", fields: {} },
    ];
    const t = familyTree(rows, relationEdges(rows), ids[0]);
    const kid = t!.generations.flatMap((g) => g.people).find((p) => p.id === ids[0])!;
    expect(kid.parents).toEqual([{ id: ids[1], adopted: false, tie: "step" }]);
  });

  it("reads relation words", () => {
    expect(familyRel("mother")?.gen).toBe(-1);
    expect(familyRel("granddaughter")?.gen).toBe(2);
    expect(familyRel("twin sister")?.gen).toBe(0);
    expect(familyRel("rival")).toBeNull();
  });

  it("places people by generation with spouses side by side and adoption marked", () => {
    const t = familyTree(rows, relationEdges(rows), MIRA)!;
    expect(t.generations.map((g) => [g.label, g.people.map((p) => p.name)])).toEqual([
      ["Parents' generation", ["Vera", "Oskar"]],
      ["Same generation", ["Mira", "Tomas", "Ilse"]],
      ["Children's generation", ["Pip"]],
    ]);
    const pip = t.generations[2].people[0];
    expect(pip.parents).toEqual([{ id: MIRA, adopted: true }]);
    expect(t.generations[1].people[0].parents).toEqual([{ id: MOM, adopted: false }]);
    expect(t.unknownParents).toEqual([]);
  });

  it("flags unknown parents when no one above is known", () => {
    const t = familyTree([row(ILSE, `${m(MIRA)} sister`), row(MIRA)], relationEdges([row(ILSE, `${m(MIRA)} sister`), row(MIRA)]), ILSE)!;
    expect(t.unknownParents.sort()).toEqual([MIRA, ILSE].sort());
    expect(familyTree(rows, relationEdges(rows), ORPHAN)!.generations).toHaveLength(1);
  });
});

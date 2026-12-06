import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  addMonster,
  formatFoes,
  MAX_GROUPS,
  parseFoes,
} from "@/features/encounters/encounter";
import { AddToEncounter } from "@/features/encounters/add-to-encounter";

const WIGHT = "00000000-0000-4000-8000-0000000000c1";
const IMP = "00000000-0000-4000-8000-0000000000c2";

describe("addMonster", () => {
  const start = parseFoes(
    `2 × Ash Wight @lib:${WIGHT} (CR 3) — guard the door\n1 × Cinder Imp @lib:${IMP} (CR 1, round 2)`,
  );

  it("adds to the same opening group", () => {
    const out = addMonster(
      start,
      { libId: WIGHT, name: "Ash Wight", cr: 3 },
      3,
    );
    expect(out?.[0].count).toBe(5);
    expect(out?.[0].tactics).toBe("guard the door");
    expect(out).toHaveLength(2);
  });

  it("starts a new opening group when the monster only arrives in a later wave", () => {
    const out = addMonster(start, { libId: IMP, name: "Cinder Imp", cr: 1 }, 2);
    expect(out).toHaveLength(3);
    expect(formatFoes(out ?? []).split("\n")[2]).toBe(
      `2 × Cinder Imp @lib:${IMP} (CR 1)`,
    );
  });

  it("refuses a new group past the builder's limit, but still merges", () => {
    const full = Array.from({ length: MAX_GROUPS }, (_, i) => ({
      ...start[0],
      libId: null,
      name: `Guard ${i}`,
    }));
    expect(
      addMonster(full, { libId: IMP, name: "Cinder Imp", cr: 1 }, 1),
    ).toBeNull();
    const withWight = [...full.slice(1), start[0]];
    expect(
      addMonster(withWight, { libId: WIGHT, name: "Ash Wight", cr: 3 }, 1)?.at(
        -1,
      )?.count,
    ).toBe(3);
  });

  it("caps a group at 20", () => {
    expect(
      addMonster(start, { libId: WIGHT, name: "Ash Wight", cr: 3 }, 50)?.[0]
        .count,
    ).toBe(20);
  });
});

describe("AddToEncounter", () => {
  it("lists the DM's encounters with their campaign", () => {
    const html = renderToStaticMarkup(
      <AddToEncounter
        libId={WIGHT}
        encounters={[{ id: "e1", name: "Crypt gate", campaign: "Ashfall" }]}
        action={() => {}}
      />,
    );
    expect(html).toContain("Crypt gate (Ashfall)");
    expect(html).toContain(`value="${WIGHT}"`);
  });

  it("says how to make one when there are none", () => {
    const html = renderToStaticMarkup(
      <AddToEncounter libId={WIGHT} encounters={[]} action={() => {}} />,
    );
    expect(html).toContain("No encounters yet");
    expect(html).not.toContain("<form");
  });
});

// Finding entries on a page and deciding what files itself. Homebrew text only.
import { describe, expect, it } from "vitest";
import {
  canFileAlone,
  findSpellsOnPage,
  proveText,
} from "@/features/library/auto-import";
import { parseSpell } from "@/features/library/parse-spell";
import { sameEntry, srdNames } from "@/features/library/srd-names";
import type { LayerItem } from "@/features/library/layer-text";

/** One text-layer run per line, in a column starting at x. */
function column(x: number, lines: string[], top = 0.1): LayerItem[] {
  return lines.map((str, i) => ({
    str,
    x,
    y: top + i * 0.015,
    w: 0.35,
    h: 0.012,
  }));
}

describe("finding spells on a page", () => {
  it("finds each spell, joins one that runs into the next column, and drops the footer", () => {
    const items = [
      ...column(0.07, [
        "the last words of a spell from the page before.",
        "EMBER LANCE",
        "Level 2 Evocation (Sorcerer, Wizard)",
        "Casting Time: Action",
        "FROST NEEDLE",
        "Evo cation Cantrip (Wizard)",
        "Casting Time: Action",
      ]),
      ...column(0.55, [
        "Range: 30 feet",
        "A needle of ice.",
        "GLOOM VEIL",
        "Level 1 Illu sion (Bard)",
      ]),
      { str: "CHAPTER 7 | SPELLS 239", x: 0.55, y: 0.95, w: 0.3, h: 0.012 },
    ];
    const { lead, entries } = findSpellsOnPage(items);
    expect(lead).toHaveLength(1);
    expect(entries.map((e) => e.name)).toEqual([
      "EMBER LANCE",
      "FROST NEEDLE",
      "GLOOM VEIL",
    ]);
    // Frost Needle continues at the top of the right column.
    expect(entries[1].boxes).toHaveLength(2);
    expect(entries[1].boxes[1].x).toBeGreaterThan(0.5);
    // The footer is not part of the last spell.
    const last = entries[2].boxes[0];
    expect(last.y + last.h).toBeLessThan(0.9);
  });

  it("finds nothing on a page without spells", () => {
    expect(
      findSpellsOnPage(column(0.07, ["Some rules text.", "More text."]))
        .entries,
    ).toEqual([]);
  });
});

describe("filing without the DM", () => {
  it("files an entry with no open checks whose numbers are proven", () => {
    expect(
      canFileAlone({
        openIssues: 0,
        checkedAgainstReference: true,
        readsAgree: null,
      }).ok,
    ).toBe(true);
    expect(
      canFileAlone({
        openIssues: 0,
        checkedAgainstReference: false,
        readsAgree: true,
      }).ok,
    ).toBe(true);
  });

  it("queues anything with a check, or numbers only one read saw", () => {
    expect(
      canFileAlone({
        openIssues: 1,
        checkedAgainstReference: true,
        readsAgree: true,
      }),
    ).toEqual({ ok: false, why: "Needs a check" });
    expect(
      canFileAlone({
        openIssues: 0,
        checkedAgainstReference: false,
        readsAgree: false,
      }).ok,
    ).toBe(false);
    expect(
      canFileAlone({
        openIssues: 0,
        checkedAgainstReference: false,
        readsAgree: null,
      }).ok,
    ).toBe(false);
  });
});

describe("proving the text by two reads", () => {
  const t = (x: { d: string }) => x.d;
  it("files text whose numbers the layer and an OCR read agree on", () => {
    const r = proveText(
      { d: "It takes 3d6 damage." },
      {
        ocr: { d: "It takes 3d6 damage." },
        sharp: null,
        layer: { d: "It takes 3d6 damage." },
      },
      t,
    );
    expect(r.proven).toBe(true);
  });

  it("swaps in the OCR read that agrees with the layer", () => {
    const r = proveText(
      { d: "It takes 3d8 damage." },
      {
        ocr: { d: "It takes 3d8 damage." },
        sharp: { d: "It takes 3d6 damage." },
        layer: { d: "It takes 3d6 damage." },
      },
      t,
    );
    expect(r).toEqual({ take: { d: "It takes 3d6 damage." }, proven: true });
  });

  it("proves nothing without a text layer", () => {
    const one = { d: "It takes 3d6 damage." };
    expect(
      proveText(one, { ocr: one, sharp: one, layer: null }, t).proven,
    ).toBe(false);
  });
});

describe("names the SRD prints differently", () => {
  it("looks up a possessive or renamed entry by its SRD name", () => {
    expect(srdNames("Tasha's Hideous Laughter")).toContain("Hideous Laughter");
    expect(srdNames("Bigby's Hand")).toContain("Arcane Hand");
    expect(sameEntry("Mordenkainen's Faithful Hound", "Faithful Hound")).toBe(
      true,
    );
    expect(sameEntry("Faithful Hound", "Arcane Hand")).toBe(false);
  });

  it("reads a garbled possessive as one", () => {
    const { spell } = parseSpell(
      "MORDENKAINEN''S FAITHFUL HOUND\nLevel 4 Conjuration (Wizard)\nCasting Time: Action\nRange: 30 feet\nComponents: V, S\nDuration: 8 hours\nA phantom watchdog appears.",
    );
    expect(spell.name).toBe("Mordenkainen's Faithful Hound");
  });
});

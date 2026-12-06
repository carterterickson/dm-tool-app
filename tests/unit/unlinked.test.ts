import { describe, expect, it } from "vitest";
import { findUnlinked, linkAll, matchNames } from "@/features/lore/unlinked";

const ID = "00000000-0000-4000-8000-000000000010";
const OTHER = "00000000-0000-4000-8000-000000000011";
const names = matchNames("Ysolde Varn", ["The Grey Lady", "Ysolde", "Yv"]);

describe("unlinked mentions", () => {
  it("matches the name and aliases, longest first, skipping very short ones", () => {
    expect(names).toEqual(["The Grey Lady", "Ysolde Varn", "Ysolde"]);
  });
  it("finds plain mentions but not linked ones, code, or parts of other words", () => {
    const md = `Ysolde runs the docks.\n@[Ysolde Varn](${ID}) again. \`Ysolde\` in code.\nYsoldes is not her. ask the grey lady.`;
    expect(findUnlinked(md, names).map((h) => h.text)).toEqual(["Ysolde", "the grey lady"]);
  });
  it("links every hit and leaves existing links to others alone", () => {
    const md = `Ysolde Varn met @[Brann](${OTHER}) and Ysolde.\n[[stat:Ysolde]] stays.`;
    const r = linkAll(md, names, ID);
    expect(r.count).toBe(2);
    expect(r.md).toBe(`@[Ysolde Varn](${ID}) met @[Brann](${OTHER}) and @[Ysolde](${ID}).\n[[stat:Ysolde]] stays.`);
    expect(findUnlinked(r.md, names)).toEqual([]);
  });
});

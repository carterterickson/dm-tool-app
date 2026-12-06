// The mention box shows names only and saves @[Name](id) (note #181).
import { describe, expect, it } from "vitest";
import { applyEdit, fromStored, insertMention, toStored } from "@/features/lore/mention-model";

const ORRIN = "87560523-3524-4f27-9388-c42f5b8d7faf";
const stored = `@[Captain Orrin Galt](${ORRIN}) owes me 300 gp.`;

describe("mention model", () => {
  it("shows only the name and round-trips the id", () => {
    const d = fromStored(stored);
    expect(d.text).toBe("Captain Orrin Galt owes me 300 gp.");
    expect(toStored(d)).toBe(stored);
  });

  it("keeps the link when typing after it", () => {
    const d = fromStored(stored);
    const next = applyEdit(d, d.text + " Soon.", d.text.length + 6);
    expect(toStored(next)).toBe(`${stored} Soon.`);
  });

  it("keeps the link when typing before it", () => {
    const d = fromStored(stored);
    const next = applyEdit(d, "Note: " + d.text, 6);
    expect(toStored(next)).toBe(`Note: ${stored}`);
  });

  it("backspace into a name removes the whole name", () => {
    const d = fromStored(`Ask @[Mara Vey](m1) now`);
    expect(d.text).toBe("Ask Mara Vey now");
    const next = applyEdit(d, "Ask Mara Ve now", 11);
    expect(next.text).toBe("Ask  now");
    expect(next.caret).toBe(4);
    expect(toStored(next)).toBe("Ask  now");
  });

  it("typing inside a name unlinks it", () => {
    const d = fromStored(`@[Mara Vey](m1)`);
    const next = applyEdit(d, "MaraX Vey", 5);
    expect(toStored(next)).toBe("MaraX Vey");
  });

  it("inserts a picked name with a trailing space", () => {
    const d = fromStored("Hi @Cap and @[Mara](m1)");
    const next = insertMention(d, 3, 7, "Captain Orrin Galt", ORRIN);
    expect(next.text).toBe("Hi Captain Orrin Galt  and Mara");
    expect(toStored(next)).toBe(`Hi @[Captain Orrin Galt](${ORRIN})  and @[Mara](m1)`);
  });
});

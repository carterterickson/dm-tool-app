import { describe, expect, it } from "vitest";
import { normalizeTag, tagClass, tagHue, TAG_HUES } from "@/features/lore/tags";

describe("tag colors", () => {
  it("gives the same tag the same color, ignoring case, # and spacing", () => {
    expect(tagHue("Harbor Guild")).toBe(tagHue("#harbor-guild"));
    expect(tagClass("Undead")).toBe(tagClass(" undead "));
  });
  it("normalizes tags", () => {
    expect(normalizeTag("  #Harbor  Guild ")).toBe("harbor-guild");
  });
  it("spreads common tags across several colors", () => {
    const tags = ["undead", "faction", "harbor", "villain", "quest", "noble", "temple", "forest", "dragon", "ally"];
    const hues = new Set(tags.map(tagHue));
    expect(hues.size).toBeGreaterThanOrEqual(5);
    for (const h of hues) expect(h).toBeLessThan(TAG_HUES);
  });
});

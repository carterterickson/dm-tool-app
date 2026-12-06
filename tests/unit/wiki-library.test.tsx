// Library entries in the lore wiki (T-12.10): mentions, hover previews, embeds, and what
// players see. Homebrew entries only.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ItemCardView, SpellCardView } from "@/features/compendium/entry-cards";
import { pickRow, toItemCard, toSpellCard } from "@/features/compendium/entry";
import { libResolver } from "@/features/lore/resolver";
import {
  extractEmbeds,
  extractLibMentions,
  Markdown,
  plainText,
} from "@/lib/markdown";

const LANCE = "00000000-0000-4000-8000-0000000000a1";
const GONE = "00000000-0000-4000-8000-0000000000a2";
const md = `The cultists carry @[Ember Lance](lib:${LANCE}) scrolls and a @[Lost Thing](lib:${GONE}).\n\n[[spell:Ember Lance]]\n[[item:Lantern of Quiet Stars]]\nSee [[item:Lantern of Quiet Stars]] too.`;
const resolveLib = libResolver([
  {
    id: LANCE,
    kind: "spell",
    name: "Ember Lance",
    summary: "Level 2 Evocation",
  },
]);

describe("Library mentions", () => {
  it("finds the ids and reads as plain names", () => {
    expect(extractLibMentions(md)).toEqual([LANCE, GONE]);
    expect(plainText(md)).toContain("carry Ember Lance scrolls");
    expect(plainText("[[spell:Ember Lance]]")).toBe("Ember Lance");
  });

  it("links for the DM with a hover preview, and marks one that's gone", () => {
    const html = renderToStaticMarkup(
      <Markdown text={md} resolveLib={resolveLib} />,
    );
    expect(html).toContain(`href="/library/e/${LANCE}"`);
    expect(html).toContain("mention-card");
    expect(html).toContain("Level 2 Evocation");
    expect(html).toContain("mention-missing");
  });

  it("shows players only the names, never a link or a preview", () => {
    const html = renderToStaticMarkup(<Markdown text={md} />);
    expect(html).toContain("carry Ember Lance scrolls");
    expect(html).not.toContain("/library/");
    expect(html).not.toContain("mention-card");
    expect(html).not.toContain("lib:");
  });
});

describe("spell and item embeds", () => {
  it("finds each embed once, by kind", () => {
    expect(extractEmbeds(md)).toEqual([
      { kind: "spell", name: "Ember Lance" },
      { kind: "item", name: "Lantern of Quiet Stars" },
    ]);
  });

  it("uses the embed renderer, and shows players a name chip", () => {
    const dm = renderToStaticMarkup(
      <Markdown
        text={md}
        embed={(k, n, key) => (
          <b key={key}>
            CARD {k} {n}
          </b>
        )}
      />,
    );
    expect(dm).toContain("CARD spell Ember Lance");
    expect(dm).toContain("CARD item Lantern of Quiet Stars");
    const player = renderToStaticMarkup(<Markdown text={md} />);
    expect(player).toContain("✦ Ember Lance");
    expect(player).toContain("◆ Lantern of Quiet Stars");
  });
});

describe("cards from any stored format", () => {
  it("reads an SRD-style spell, splitting off the higher-level text", () => {
    const s = toSpellCard({
      name: "Ember Lance",
      level: 2,
      school: { name: "Evocation" },
      classes: [{ name: "Sorcerer" }, { name: "Wizard" }],
      casting_time: "Bonus Action",
      range: "60 feet",
      components: ["V", "S", "M"],
      material: "a sliver of charcoal",
      duration: "Instantaneous",
      description:
        "A lance of embers strikes one creature. It takes 3d6 Fire damage.\n Using a Higher-Level Spell Slot. The damage increases by 1d8.",
    });
    expect(s.school).toBe("Evocation");
    expect(s.higher_level).toMatch(/^Using a Higher-Level/);
    const html = renderToStaticMarkup(
      <SpellCardView s={s} source="Homebrew" />,
    );
    expect(html).toContain("Level 2 Evocation (Sorcerer, Wizard)");
    expect(html).toContain("V, S, M (a sliver of charcoal)");
  });

  it("reads an imported item and an SRD-style item", () => {
    const own = toItemCard({
      name: "Lantern of Quiet Stars",
      category: "Wondrous Item",
      rarity: "Rare",
      attunement: true,
      attunement_by: "by a wizard",
      description: "Its light makes no sound.",
    });
    expect(renderToStaticMarkup(<ItemCardView i={own} />)).toContain(
      "Wondrous Item, Rare (requires attunement by a wizard)",
    );
    const srd = toItemCard({
      name: "Lantern of Quiet Stars",
      desc: "Wondrous Item  \n Its light makes no sound.",
      rarity: { name: "Rare" },
    });
    expect(srd.category).toBe("Wondrous Item");
    expect(srd.description).toBe("Its light makes no sound.");
  });

  it("prefers the DM's own full entry, then the SRD, then a book index row", () => {
    const rows = [
      { data_format: "book-ref", source: "PHB" },
      { data_format: "5e-bits-2024", source: "SRD" },
      { data_format: "dm-tool-import", source: "Homebrew" },
    ];
    expect(pickRow(rows)?.source).toBe("Homebrew");
    expect(pickRow(rows.slice(0, 2))?.source).toBe("SRD");
  });
});

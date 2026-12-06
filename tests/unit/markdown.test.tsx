import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { makeResolver } from "@/features/lore/resolver";
import { extractStatEmbeds, Markdown, parseBlocks, plainText } from "@/lib/markdown";

const W = "00000000-0000-4000-8000-000000000001";
const NPC = "00000000-0000-4000-8000-000000000010";
const index = [{ id: NPC, name: "Ysolde Varn", type: "npc", summary: "Harbormaster of Duskport." }];

describe("mention hover preview (T-01.03.02)", () => {
  it("renders a preview card with type and summary for a known mention", () => {
    const html = renderToStaticMarkup(<Markdown text={`Ask @[Old name](${NPC}) about it.`} resolve={makeResolver(W, index)} />);
    expect(html).toContain(`href="/w/${W}/lore/${NPC}"`);
    expect(html).toContain("Ysolde Varn");
    expect(html).not.toContain("Old name");
    expect(html).toContain('role="tooltip"');
    expect(html).toContain("Harbormaster of Duskport.");
    expect(html).toContain("NPC");
  });
  it("renders a plain link when the index has no type or summary", () => {
    const html = renderToStaticMarkup(<Markdown text={`@[X](${NPC})`} resolve={makeResolver(W, [{ id: NPC, name: "Ysolde" }])} />);
    expect(html).not.toContain("tooltip");
  });
});

describe("stat-block embeds (T-01.03.06)", () => {
  const md = "Guards:\n\n[[stat:Goblin Warrior]]\n[[stat: goblin warrior ]]\nRoll [[1d20+4]] or see [[stat:Ogre]] inline.";
  it("finds each embed line once", () => {
    expect(extractStatEmbeds(md)).toEqual(["Goblin Warrior"]);
  });
  it("parses an embed line as its own block", () => {
    expect(parseBlocks(md).filter((b) => b.t === "embed")).toHaveLength(2);
  });
  it("uses the stat-block renderer and falls back to a chip", () => {
    const html = renderToStaticMarkup(<Markdown text={md} statBlock={(n, k) => <b key={k}>BLOCK {n}</b>} />);
    expect(html).toContain("BLOCK Goblin Warrior");
    expect(html).toContain("⚔ Ogre");
    expect(html).toContain("<code>1d20+4</code>");
    expect(renderToStaticMarkup(<Markdown text="[[stat:Ogre]]" />)).toContain("⚔ Ogre");
  });
  it("drops the embed syntax from plain text", () => {
    expect(plainText("[[stat:Ogre]]")).toBe("Ogre");
  });
});

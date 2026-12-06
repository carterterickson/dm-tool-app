// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { LayerItem } from "@/features/library/layer-text";
import { classifyPage, htmlToMarkdown, isDateOrTime, mhtToHtml, pastedPage, pdfPageToMarkdown, splitTitle } from "@/features/vault/onenote";
import { parseVault, planImport, type VaultFile } from "@/features/vault/parse";

const dir = path.resolve(__dirname, "../fixtures/onenote");

/** Same reading as the browser's layerItems (src/features/library/ocr.ts), via pdf.js in Node. */
async function readPdf(file: string): Promise<LayerItem[][]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useWorkerFetch: false }).promise;
  const pages: LayerItem[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: LayerItem[] = [];
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const t = pdfjs.Util.transform(viewport.transform, it.transform);
      const h = Math.hypot(t[2], t[3]) || it.height;
      items.push({ str: it.str, x: t[4] / viewport.width, y: (t[5] - h) / viewport.height, w: (it.width * viewport.scale) / viewport.width, h: h / viewport.height });
    }
    pages.push(items);
  }
  return pages;
}

async function sampleExport(): Promise<VaultFile[]> {
  const files: VaultFile[] = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".pdf")).sort()) {
    const { title, md } = pdfPageToMarkdown(await readPdf(path.join(dir, name)), name);
    files.push({ path: `${title}.md`, text: md, onenote: true });
  }
  return files;
}

describe("OneNote PDF pages", () => {
  it("reads title, drops the date and time, keeps headings, bullets and paragraphs", async () => {
    const { title, md } = pdfPageToMarkdown(await readPdf(path.join(dir, "Ysolde Varn.pdf")), "Ysolde Varn.pdf");
    expect(title).toBe("Ysolde Varn");
    expect(md).not.toMatch(/December|3:45/);
    expect(md).toContain("Harbormaster of Duskport. She is sharp, tired and owes the Tide Guild a great deal of money after the warehouse fire.");
    expect(md).toMatch(/^## Wants$/m);
    expect(md).toMatch(/^- To clear her debt before the Tide Guild collects\.$/m);
    expect(md).toMatch(/^ {2}- He knows about the fire\.$/m);
    expect(md).toMatch(/^## Secret$/m);
  });

  it("sorts, tags and links a sample export, and queues the unclear page", async () => {
    const { notes } = parseVault(await sampleExport());
    const by = (n: string) => notes.find((x) => x.name === n)!;
    expect(by("Ysolde Varn").type).toBe("npc");
    expect(by("Duskport").type).toBe("location");
    expect(by("Session 11 recap")).toMatchObject({ type: "lore" });
    expect(by("Session 11 recap").tags).toContain("session-notes");
    const rumours = by("Rumours");
    expect(rumours.type).toBe("inbox");
    expect(rumours.tags).toEqual(expect.arrayContaining(["onenote", "needs-sorting"]));
    expect(rumours.guesses!.length).toBeGreaterThanOrEqual(2);
    for (const n of notes) expect(n.tags).toContain("onenote");

    let i = 0;
    const plan = planImport(notes, [{ id: "guild-1", name: "The Tide Guild", aliases: ["Tide Guild"] }], () => `id-${i++}`);
    const y = plan.planned.find((p) => p.name === "Ysolde Varn")!;
    const d = plan.planned.find((p) => p.name === "Duskport")!;
    // First mention of each known name becomes a link; the page never links to itself.
    expect(y.md).toContain(`@[Duskport](${d.id})`);
    expect(y.md).toContain("@[Tide Guild](guild-1)");
    expect(y.md.match(/@\[Tide Guild\]/g)).toHaveLength(1);
    expect(d.md).toContain(`@[Ysolde Varn](${y.id})`);
    expect(d.md).not.toContain(`](${d.id})`);
    expect(plan.planned.find((p) => p.name === "Session 11 recap")!.md).toContain(`@[Ysolde Varn](${y.id})`);
  });
});

describe("OneNote paste and .mht", () => {
  // What OneNote for Mac puts on the clipboard: styled <p>s, bold spans, nested lists.
  const html = `<html><body><div>
    <p style="margin:0in;font-family:Calibri Light;font-size:20.0pt">The Tide Guild</p>
    <p style="margin:0in;font-size:10.0pt;color:#767676">Tuesday, December 2, 2025</p>
    <p style="margin:0in;font-size:10.0pt;color:#767676">3:45 PM</p>
    <p style="margin:0in;font-size:11.0pt">Dockworkers' <span style="font-weight:bold">guild</span> of Duskport. Members swear on salt.</p>
    <p style="margin:0in;font-size:14.0pt">Leaders</p>
    <ul><li>Old Maren<ul><li>Owes nobody</li></ul></li><li>Brann Kettle</li></ul>
    <img src="x.png">
    <table><tr><td>Rank</td><td>Dues</td></tr></table>
  </div></body></html>`;

  it("turns clipboard HTML into a titled note", () => {
    const page = pastedPage(html, "")!;
    expect(page.path).toBe("The Tide Guild.md");
    expect(page.onenote).toBe(true);
    expect(page.text).not.toMatch(/December|3:45/);
    expect(page.text).toContain("Dockworkers' **guild** of Duskport. Members swear on salt.");
    expect(page.text).toMatch(/^## Leaders$/m);
    expect(page.text).toMatch(/^- Old Maren$/m);
    expect(page.text).toMatch(/^ {2}- Owes nobody$/m);
    expect(page.text).toContain("| Rank | Dues |");
    const { notes } = parseVault([page]);
    expect(notes[0]).toMatchObject({ name: "The Tide Guild", type: "faction", images: 1 });
  });

  it("falls back to plain text when the clipboard has no HTML", () => {
    expect(pastedPage("", "Brann Kettle\nInnkeeper of the Drowned Eel.")).toMatchObject({ path: "Brann Kettle.md", text: "Innkeeper of the Drowned Eel." });
    expect(pastedPage("", "  ")).toBeNull();
  });

  it("reads a Windows .mht section export (quoted-printable)", () => {
    const mht = [
      "MIME-Version: 1.0",
      'Content-Type: multipart/related; boundary="----=_NextPart_01"',
      "",
      "------=_NextPart_01",
      'Content-Type: text/html; charset="utf-8"',
      "Content-Transfer-Encoding: quoted-printable",
      "",
      '<html><body><p style=3D"font-size:20.0pt">Caf=C3=A9 Nimbus</p><p>A tavern by the =',
      "gate.</p></body></html>",
      "------=_NextPart_01--",
    ].join("\r\n");
    const md = htmlToMarkdown(mhtToHtml(mht));
    expect(md).toBe("# Café Nimbus\n\nA tavern by the gate.");
    expect(splitTitle(md)).toEqual({ title: "Café Nimbus", md: "A tavern by the gate." });
  });
});

describe("sorting pages", () => {
  it("files clear pages and sends unclear ones to the inbox with choices", () => {
    expect(classifyPage("Blade of Dawn", "Wondrous item, rare (requires attunement). Deals an extra 1d6 radiant damage.").type).toBe("item");
    expect(classifyPage("Sel'ra", "Goddess of the moon. Her clerics take the Twilight domain; worshippers leave salt.").type).toBe("deity");
    expect(classifyPage("Brann Kettle", "Innkeeper of the Drowned Eel. He is loud and he knows everyone.").type).toBe("npc");
    expect(classifyPage("Anything", "Some text", "Factions").type).toBe("faction");
    const unclear = classifyPage("Ideas", "Maybe the moon is hollow.");
    expect(unclear).toMatchObject({ type: "inbox", confident: false });
    expect(unclear.guesses).toContain("lore");
  });

  it("splits a list page (NPCs) into one entry per heading", () => {
    const { notes } = parseVault([{ path: "NPCs.md", text: "## Ysolde Varn\nHarbormaster.\n\n## Brann Kettle\nInnkeeper.", onenote: true }]);
    expect(notes.map((n) => [n.name, n.type])).toEqual([
      ["Ysolde Varn", "npc"],
      ["Brann Kettle", "npc"],
    ]);
  });

  it("knows OneNote's date and time lines", () => {
    for (const s of ["Tuesday, December 2, 2025", "3:45 PM", "12/2/2025", "Dec 2, 2025 3:45 PM"]) expect(isDateOrTime(s)).toBe(true);
    expect(isDateOrTime("Duskport at dusk")).toBe(false);
  });
});

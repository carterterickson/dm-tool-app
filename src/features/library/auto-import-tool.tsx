"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import Link from "next/link";
import { useRef, useState } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import {
  createBookSource,
  getSrdEntry,
  queueEntry,
  saveCreature,
  saveItem,
  saveSpell,
} from "./actions";
import { canFileAlone, findEntriesOnPage, proveText } from "./auto-import";
import { artTitle, matchArt, type PlacedEntry } from "./art-match";
import { keepBookArt, keepBookPage } from "./book-art";
import { findArt } from "./find-art";
import { findBlocks, iou, toGray } from "./find-blocks";
import { linesInBox, type LayerItem } from "./layer-text";
import {
  layerItems,
  ocrPageItems,
  openPdf,
  readBlock,
  renderPage,
  SHARP_SCALE,
  snapshot,
  type Box,
} from "./ocr";
import { parseItem } from "./parse-item";
import { is2024Layout, parseSpell, type Spell } from "./parse-spell";
import { toReference } from "./reference";
import { review } from "./review";
import { srdNames } from "./srd-names";
import { reviewItem, toItemReference } from "./review-item";
import { reviewSpell, toSpellReference } from "./review-spell";

type Book = { id: string; title: string };
type Logged = {
  name: string;
  page: number;
  kind: "spell" | "item" | "creature" | "picture";
  result: "filed" | "queued" | "failed" | "kept";
  note?: string;
};
type Part = { page: number; box: Box };
/** Where an entry was saved: the Library, or the review queue. */
type Saved = { entryId: string | null; queueId: string | null };

const SRD = "the SRD 5.2.1";

/**
 * Import a whole book (T-12.09.14): read every page, find each spell and stat block,
 * review it the same way as a hand-picked selection, file what is proven, and queue
 * the rest for the DM. The PDF stays in this browser; only entries are uploaded.
 */
export function AutoImportTool({
  books: initialBooks,
  creatureNames,
  spellNames,
  itemNames,
}: {
  books: Book[];
  creatureNames: string[];
  spellNames: string[];
  itemNames: string[];
}) {
  const [books, setBooks] = useState(initialBooks);
  const [bookId, setBookId] = useState(initialBooks[0]?.id ?? "");
  const [newTitle, setNewTitle] = useState("");
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState("");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [offset, setOffset] = useState("");
  const [wantSpells, setWantSpells] = useState(true);
  const [wantCreatures, setWantCreatures] = useState(true);
  const [wantItems, setWantItems] = useState(true);
  const [wantArt, setWantArt] = useState(true);
  const [running, setRunning] = useState(false);
  const [page, setPage] = useState(0);
  const [log, setLog] = useState<Logged[]>([]);
  const [status, setStatus] = useState("");
  const stop = useRef(false);

  const filed = log.filter((l) => l.result === "filed").length;
  const queued = log.filter((l) => l.result === "queued").length;
  const failed = log.filter((l) => l.result === "failed").length;
  const pictures = log.filter((l) => l.result === "kept").length;

  async function onFile(file: File | undefined) {
    if (!file) return;
    setStatus("Opening PDF…");
    const d = await openPdf(file);
    setDoc(d);
    setFileName(file.name);
    setFrom(1);
    setTo(d.numPages);
    setStatus("");
  }

  async function addBook() {
    const res = await createBookSource(newTitle);
    if ("error" in res) return setStatus(res.error);
    setBooks((b) => [res, ...b]);
    setBookId(res.id);
    setNewTitle("");
  }

  async function run() {
    if (!doc || !bookId) return;
    stop.current = false;
    setRunning(true);
    setLog([]);
    const pageOffset = Number.parseInt(offset, 10);
    const bookPage = (p: number) =>
      Number.isFinite(pageOffset) && p - pageOffset > 0 ? p - pageOffset : null;
    const note = (l: Logged) => setLog((xs) => [l, ...xs].slice(0, 400));
    const bookTitle = books.find((b) => b.id === bookId)?.title ?? "Book";
    // Entries saved so far, by page and place, so pictures beside them can join them.
    const placed: PlacedEntry<Saved>[] = [];
    const place = (part: Part, name: string, saved: Saved) =>
      placed.push({ page: part.page, box: part.box, name, ref: saved });
    const taken = new Set<Saved>();
    // Pictures found on a page wait until the next page is read: full-page art often sits
    // just before its entry.
    let waiting: {
      page: number;
      canvas: HTMLCanvasElement;
      boxes: Box[];
    } | null = null;
    const titles = new Map<string, number>();
    async function keepPictures(w: NonNullable<typeof waiting>) {
      // The page itself, so a crop can be redone by hand later. Best effort.
      if (w.boxes.length)
        await keepBookPage({ page: w.canvas, sourceId: bookId, pdfPage: w.page }).catch(() => {});
      for (const m of matchArt(w.page, w.boxes, placed, taken)) {
        if (stop.current) return;
        const name = m.name;
        const key = `${w.page}|${name ?? ""}`;
        const nth = (titles.get(key) ?? 0) + 1;
        titles.set(key, nth);
        const title = artTitle(name, bookTitle, bookPage(w.page), w.page, nth);
        try {
          const res = await keepBookArt({
            page: w.canvas,
            box: m.art.box,
            sourceId: bookId,
            title,
            pdfPage: w.page,
            bookPage: bookPage(w.page),
            entryId: m.entry?.ref.entryId ?? null,
            queueId: m.entry?.ref.queueId ?? null,
          });
          note({
            name: title,
            page: w.page,
            kind: "picture",
            result: "kept",
            note:
              res === "duplicate"
                ? "Already in your picture library."
                : m.entry
                  ? `Added to ${m.entry.name}.`
                  : "In your picture library.",
          });
        } catch (err) {
          note({
            name: title,
            page: w.page,
            kind: "picture",
            result: "failed",
            note: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    // Pages already rendered and read, kept for an entry that runs onto the next page.
    const pages = new Map<
      number,
      { canvas: HTMLCanvasElement; items: LayerItem[]; ocrd: boolean }
    >();
    const sharp = new Map<number, HTMLCanvasElement>();
    const pageAt = async (n: number) => {
      let p = pages.get(n);
      if (!p) {
        const canvas = await renderPage(doc, n);
        let items = await layerItems(doc, n);
        // A photographed book has no text layer: read the whole page to find entries.
        const ocrd =
          items
            .map((i) => i.str)
            .join("")
            .trim().length < 40;
        if (ocrd && (wantSpells || wantItems)) {
          setStatus(
            `Reading page ${n} of ${to} (no text layer, so this is slower)…`,
          );
          items = await ocrPageItems(canvas);
        }
        p = { canvas, items, ocrd };
        pages.set(n, p);
        for (const k of pages.keys()) if (k < n - 1) pages.delete(k);
      }
      return p;
    };
    const sharpAt = async (n: number) => {
      let c = sharp.get(n);
      if (!c) {
        c = await renderPage(doc, n, SHARP_SCALE);
        sharp.clear();
        sharp.set(n, c);
      }
      return c;
    };

    /** OCR, text layer and (when something is unsure) a sharper OCR of every part. */
    async function readParts(parts: Part[], sharpToo: boolean) {
      const ocr: string[] = [];
      const layer: string[] = [];
      const sharpRead: string[] = [];
      for (const { page: n, box } of parts) {
        const p = await pageAt(n);
        ocr.push((await readBlock(p.canvas, box)).text);
        layer.push(linesInBox(p.items, box));
        if (sharpToo)
          sharpRead.push((await readBlock(await sharpAt(n), box)).text);
      }
      return {
        text: ocr.join("\n"),
        layerText: layer.join("\n"),
        sharpText: sharpRead.join("\n"),
      };
    }

    async function image(parts: Part[]) {
      const first = parts[0];
      const p = await pageAt(first.page);
      return snapshot(p.canvas, first.box) || null;
    }

    /** The SRD's copy, under the book's name or the SRD's generic one. */
    async function srdEntry(kind: "spell" | "magic_item", name: string) {
      for (const n of srdNames(name)) {
        const d = await getSrdEntry(kind, n);
        if (d) return d;
      }
      return null;
    }

    /** One entry's failure (a dropped connection) is logged; the book goes on. */
    async function safely(
      name: string,
      page: number,
      kind: Logged["kind"],
      f: () => Promise<void>,
    ) {
      try {
        await f();
      } catch (err) {
        note({
          name,
          page,
          kind,
          result: "failed",
          note: err instanceof Error ? err.message : String(err),
        });
      }
    }

    async function doSpell(parts: Part[]) {
      return safely("A spell", parts[0].page, "spell", () => readSpell(parts));
    }

    async function readSpell(parts: Part[]) {
      const n = parts[0].page;
      let reads = await readParts(parts, false);
      let r = reviewSpell(reads.text, {
        layerText: reads.layerText,
        knownNames: spellNames,
      });
      if (r.issues.some((i) => i.fixOnly)) {
        reads = await readParts(parts, true);
        r = reviewSpell(reads.text, { ...reads, knownNames: spellNames });
      }
      const srd = await srdEntry("spell", r.spell.name);
      const reference = srd
        ? { ...toSpellReference(srd, SRD), sameText: is2024Layout(reads.text) }
        : undefined;
      if (reference)
        r = reviewSpell(reads.text, {
          ...reads,
          knownNames: spellNames,
          reference,
        });
      // Without the SRD, the text's numbers need two independent reads to agree: the
      // text layer and an OCR pass (read sharper if the first pass disagrees). A page
      // read by OCR has no independent second read.
      const ocrd = (await pageAt(n)).ocrd;
      let readsAgree: boolean | null = null;
      if (!reference && reads.layerText.trim() && !ocrd) {
        const spellText = (x: Spell) => `${x.description} ${x.higher_level}`;
        const parsed = (t: string) => (t.trim() ? parseSpell(t).spell : null);
        let pv = proveText(
          r.spell,
          {
            ocr: parsed(reads.text),
            layer: parsed(reads.layerText),
            sharp: parsed(reads.sharpText),
          },
          spellText,
        );
        if (!pv.proven && !reads.sharpText) {
          reads = await readParts(parts, true);
          r = reviewSpell(reads.text, { ...reads, knownNames: spellNames });
          pv = proveText(
            r.spell,
            {
              ocr: parsed(reads.text),
              layer: parsed(reads.layerText),
              sharp: parsed(reads.sharpText),
            },
            spellText,
          );
        }
        r.spell.description = pv.take.description;
        r.spell.higher_level = pv.take.higher_level;
        readsAgree = pv.proven;
      }
      const decision = canFileAlone({
        openIssues: r.issues.length,
        checkedAgainstReference: !!reference,
        readsAgree,
      });
      const name = r.spell.name || "Unnamed spell";
      if (decision.ok) {
        const res = await saveSpell(bookId, {
          ...r.spell,
          book_page: bookPage(n),
          pdf_page: n,
          import_check: {
            fixed: r.fixes.map((f) => f.message),
            automatic: true,
          },
        });
        if (!("error" in res)) {
          place(parts[0], name, { entryId: res.id, queueId: null });
          return note({ name, page: n, kind: "spell", result: "filed" });
        }
      }
      const messages = r.issues.length
        ? r.issues.map((i) => i.message)
        : [decision.why ?? "Needs a look"];
      const res = await queueEntry({
        sourceId: bookId,
        kind: "spell",
        name,
        pdfPage: n,
        bookPage: bookPage(n),
        item: r.spell,
        issues: messages,
        reads: {
          ...reads,
          reference: srd ? { data: srd, sameText: reference?.sameText } : null,
        },
        image: await image(parts),
      });
      if (!("error" in res))
        place(parts[0], name, { entryId: null, queueId: res.id });
      note({
        name,
        page: n,
        kind: "spell",
        result: "error" in res ? "failed" : "queued",
        note: "error" in res ? res.error : messages[0],
      });
    }

    async function doCreature(n: number, box: Box) {
      return safely("A stat block", n, "creature", () => readCreature(n, box));
    }

    async function readCreature(n: number, box: Box) {
      const parts = [{ page: n, box }];
      let reads = await readParts(parts, false);
      let r = review(reads.text, {
        layerText: reads.layerText,
        knownNames: creatureNames,
      });
      // Not a stat block (a sidebar or a table): leave it.
      if (r.monster.hit_points === null && !r.monster.armor_class.length)
        return;
      if (r.issues.some((i) => i.fixOnly)) {
        reads = await readParts(parts, true);
        r = review(reads.text, { ...reads, knownNames: creatureNames });
      }
      const srd = await getSrdEntry("creature", r.monster.name);
      if (srd)
        r = review(reads.text, {
          ...reads,
          knownNames: creatureNames,
          reference: toReference(srd, SRD, "2024"),
        });
      const name = r.monster.name || "Unnamed creature";
      const extra = r.warnings.filter((w) => w.startsWith("Text without"));
      if (!r.issues.length && !extra.length) {
        const res = await saveCreature(bookId, {
          ...r.monster,
          ...(bookPage(n) ? { book_page: bookPage(n) } : {}),
          pdf_page: n,
          import_check: {
            fixed: r.fixes.map((f) => f.message),
            automatic: true,
          },
        });
        if (!("error" in res)) {
          place(parts[0], name, { entryId: res.id, queueId: null });
          return note({ name, page: n, kind: "creature", result: "filed" });
        }
      }
      const messages = [...r.issues.map((i) => i.message), ...extra];
      const res = await queueEntry({
        sourceId: bookId,
        kind: "creature",
        name,
        pdfPage: n,
        bookPage: bookPage(n),
        item: r.monster as unknown as Record<string, unknown>,
        issues: messages.length ? messages : ["Needs a look"],
        reads: { ...reads, reference: srd ? { data: srd } : null },
        image: await image(parts),
      });
      if (!("error" in res))
        place(parts[0], name, { entryId: null, queueId: res.id });
      note({
        name,
        page: n,
        kind: "creature",
        result: "error" in res ? "failed" : "queued",
        note: "error" in res ? res.error : messages[0],
      });
    }

    async function doItem(parts: Part[]) {
      return safely("An item", parts[0].page, "item", () => readItem(parts));
    }

    async function readItem(parts: Part[]) {
      const n = parts[0].page;
      let reads = await readParts(parts, false);
      let r = reviewItem(reads.text, {
        layerText: reads.layerText,
        knownNames: itemNames,
      });
      if (r.issues.some((i) => i.fixOnly)) {
        reads = await readParts(parts, true);
        r = reviewItem(reads.text, { ...reads, knownNames: itemNames });
      }
      const srd = await srdEntry("magic_item", r.item.name);
      // 2024 books print the type line in title case ("Wondrous Item, Rare").
      const sameText =
        /,\s*(Common|Uncommon|Rare|Very Rare|Legendary|Artifact|Rarity Varies)\b/.test(
          reads.text,
        );
      const reference = srd
        ? { ...toItemReference(srd, SRD), sameText }
        : undefined;
      if (reference)
        r = reviewItem(reads.text, {
          ...reads,
          knownNames: itemNames,
          reference,
        });
      const ocrd = (await pageAt(n)).ocrd;
      let readsAgree: boolean | null = null;
      if (!reference && reads.layerText.trim() && !ocrd) {
        const parsed = (t: string) => (t.trim() ? parseItem(t).item : null);
        const pv = proveText(
          r.item,
          {
            ocr: parsed(reads.text),
            layer: parsed(reads.layerText),
            sharp: parsed(reads.sharpText),
          },
          (x) => x.description,
        );
        r.item.description = pv.take.description;
        readsAgree = pv.proven;
      }
      const decision = canFileAlone({
        openIssues: r.issues.length,
        checkedAgainstReference: !!reference,
        readsAgree,
      });
      const name = r.item.name || "Unnamed item";
      if (decision.ok) {
        const res = await saveItem(bookId, {
          ...r.item,
          book_page: bookPage(n),
          pdf_page: n,
          import_check: {
            fixed: r.fixes.map((f) => f.message),
            automatic: true,
          },
        });
        if (!("error" in res)) {
          place(parts[0], name, { entryId: res.id, queueId: null });
          return note({ name, page: n, kind: "item", result: "filed" });
        }
      }
      const messages = r.issues.length
        ? r.issues.map((i) => i.message)
        : [decision.why ?? "Needs a look"];
      const res = await queueEntry({
        sourceId: bookId,
        kind: "magic_item",
        name,
        pdfPage: n,
        bookPage: bookPage(n),
        item: r.item,
        issues: messages,
        reads: { ...reads, reference: srd ? { data: srd, sameText } : null },
        image: await image(parts),
      });
      if (!("error" in res))
        place(parts[0], name, { entryId: null, queueId: res.id });
      note({
        name,
        page: n,
        kind: "item",
        result: "error" in res ? "failed" : "queued",
        note: "error" in res ? res.error : messages[0],
      });
    }

    // The last entry on a page may go on over the page; it waits for the next one.
    const pending: Record<"spell" | "item", Part[] | null> = {
      spell: null,
      item: null,
    };
    const read = (kind: "spell" | "item", parts: Part[]) =>
      kind === "spell" ? doSpell(parts) : doItem(parts);
    try {
      for (let n = from; n <= to && !stop.current; n++) {
        setPage(n);
        setStatus(`Reading page ${n} of ${to}…`);
        const p = await pageAt(n);
        const textBoxes: Box[] = [];
        for (const kind of ["spell", "item"] as const) {
          if (kind === "spell" ? !wantSpells : !wantItems) continue;
          const { lead, entries } = findEntriesOnPage(p.items, kind);
          const open = pending[kind];
          if (open) {
            open.push(...lead.map((box) => ({ page: n, box })));
            // Complete once another entry starts, or the page opens with something else.
            if (entries.length || !lead.length) {
              await read(kind, open);
              pending[kind] = null;
            }
          }
          for (const [k, e] of entries.entries()) {
            textBoxes.push(...e.boxes);
            const parts = e.boxes.map((box) => ({ page: n, box }));
            if (k === entries.length - 1) pending[kind] = parts;
            else if (!stop.current) await read(kind, parts);
          }
        }
        if (wantCreatures) {
          const ctx = p.canvas.getContext("2d");
          const blocks = ctx
            ? findBlocks(
                toGray(
                  ctx.getImageData(0, 0, p.canvas.width, p.canvas.height).data,
                  p.canvas.width,
                  p.canvas.height,
                ),
              )
            : [];
          for (const b of blocks) {
            if (stop.current) break;
            if (textBoxes.some((s) => iou(s, b) > 0.2)) continue;
            await doCreature(n, b);
          }
        }
        if (wantArt) {
          // Last page's pictures, now that this page's entries are known.
          if (waiting && !stop.current) await keepPictures(waiting);
          waiting = null;
          const ctx = p.canvas.getContext("2d");
          const boxes = ctx
            ? findArt(
                ctx.getImageData(0, 0, p.canvas.width, p.canvas.height),
                p.items,
              )
            : [];
          if (boxes.length) waiting = { page: n, canvas: p.canvas, boxes };
        }
      }
      for (const kind of ["spell", "item"] as const) {
        const last = pending[kind];
        if (last && !stop.current) await read(kind, last);
      }
      if (waiting && !stop.current) await keepPictures(waiting);
      setStatus(stop.current ? "Stopped." : "Done.");
    } catch (err) {
      setStatus(
        `Stopped by an error: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section
        className={`${card} flex flex-col gap-3`}
        aria-label="Book and file"
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Save into book</span>
          <select
            className={input}
            value={bookId}
            onChange={(e) => setBookId(e.target.value)}
            disabled={running}
          >
            {books.length === 0 && <option value="">No books yet</option>}
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <input
            className={input}
            placeholder="New book, e.g. Player's Handbook (2024)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <button
            type="button"
            className={buttonQuiet}
            onClick={addBook}
            disabled={running}
          >
            Add book
          </button>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">PDF on this computer</span>
          <input
            type="file"
            accept="application/pdf"
            className="text-sm"
            disabled={running}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          <span className="text-muted">
            The file stays on this computer. Only the entries and pictures it
            finds are uploaded, to your private library.
          </span>
        </label>
        {doc && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">From page</span>
                <input
                  className={`${input} tabular-nums`}
                  type="number"
                  min={1}
                  max={doc.numPages}
                  value={from}
                  onChange={(e) => setFrom(Math.max(1, Number(e.target.value)))}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">To page</span>
                <input
                  className={`${input} tabular-nums`}
                  type="number"
                  min={1}
                  max={doc.numPages}
                  value={to}
                  onChange={(e) =>
                    setTo(Math.min(doc.numPages, Number(e.target.value)))
                  }
                />
              </label>
              <label className="col-span-2 flex flex-col gap-1 text-sm sm:col-span-1">
                <span className="font-medium">PDF pages before page 1</span>
                <input
                  className={`${input} tabular-nums`}
                  type="number"
                  min={0}
                  placeholder="Optional"
                  value={offset}
                  onChange={(e) => setOffset(e.target.value)}
                />
              </label>
            </div>
            <fieldset className="flex flex-wrap gap-4 text-sm">
              <legend className="mb-1 font-medium">Look for</legend>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={wantSpells}
                  onChange={(e) => setWantSpells(e.target.checked)}
                />
                Spells
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={wantCreatures}
                  onChange={(e) => setWantCreatures(e.target.checked)}
                />
                Stat blocks
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={wantItems}
                  onChange={(e) => setWantItems(e.target.checked)}
                />
                Magic items
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={wantArt}
                  onChange={(e) => setWantArt(e.target.checked)}
                />
                Pictures
              </label>
            </fieldset>
            <div className="flex gap-2">
              {running ? (
                <button
                  type="button"
                  className={buttonQuiet}
                  onClick={() => (stop.current = true)}
                >
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  className={button}
                  onClick={run}
                  disabled={
                    !bookId ||
                    (!wantSpells && !wantCreatures && !wantItems && !wantArt)
                  }
                >
                  Import pages {from}–{to} of {fileName}
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {status && (
        <p role="status" className="text-sm text-muted">
          {status}
        </p>
      )}

      {(running || log.length > 0) && (
        <section
          className={`${card} flex flex-col gap-3`}
          aria-label="Progress"
        >
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span>
              Page <strong className="tabular-nums">{page}</strong> of {to}
            </span>
            <span className="text-good">
              Filed <strong className="tabular-nums">{filed}</strong>
            </span>
            <span className="text-warn">
              For you to check{" "}
              <strong className="tabular-nums">{queued}</strong>
            </span>
            {pictures > 0 && (
              <span>
                Pictures <strong className="tabular-nums">{pictures}</strong>
              </span>
            )}
            {failed > 0 && (
              <span className="text-bad">
                Not saved <strong className="tabular-nums">{failed}</strong>
              </span>
            )}
          </div>
          {queued > 0 && (
            <Link
              href="/library/queue"
              className="text-sm underline underline-offset-2"
            >
              Open the review queue
            </Link>
          )}
          <ul className="flex max-h-96 flex-col gap-1 overflow-y-auto text-sm">
            {log.map((l, i) => (
              <li key={`${i}-${l.name}`} className="flex flex-col">
                <span>
                  <span
                    className={
                      l.result === "filed" || l.result === "kept"
                        ? "text-good"
                        : l.result === "queued"
                          ? "text-warn"
                          : "text-bad"
                    }
                  >
                    {l.result === "filed"
                      ? "Filed"
                      : l.result === "queued"
                        ? "To check"
                        : l.result === "kept"
                          ? "Picture"
                          : "Not saved"}
                  </span>{" "}
                  {l.name} <span className="text-muted">(p. {l.page})</span>
                </span>
                {l.note && <span className="text-muted">{l.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

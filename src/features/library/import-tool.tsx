"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import { createBookSource, getSrdReference, saveCreature } from "./actions";
import { applyConfirmed } from "./check-statblock";
import { findBlocks, toGray } from "./find-blocks";
import {
  openPdf,
  readBlock,
  readLayer,
  renderPage,
  SHARP_SCALE,
  type Box,
} from "./ocr";
import type { Monster } from "./parse-statblock";
import { toReference, type Reference } from "./reference";
import { review, type Fix, type ReviewIssue } from "./review";

type Book = { id: string; title: string };

/**
 * Import my PDFs (F-12.09): open a PDF from this computer, pick or drag a box around a
 * stat block, read it with OCR, fix anything it misread, and save it to one of your
 * private books. Every number the game's math can check is checked; saving stays locked
 * until each flagged item is fixed or confirmed against the book.
 */
export function ImportTool({
  books: initialBooks,
  knownNames = [],
}: {
  books: Book[];
  knownNames?: string[];
}) {
  const [books, setBooks] = useState(initialBooks);
  const [bookId, setBookId] = useState(initialBooks[0]?.id ?? "");
  const [newTitle, setNewTitle] = useState("");
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState("");
  const [pageNo, setPageNo] = useState(1);
  const [pageImg, setPageImg] = useState("");
  const pageCanvas = useRef<HTMLCanvasElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  // Only the latest page render may update the screen (a slow earlier one is dropped).
  const renderSeq = useRef(0);
  const [text, setText] = useState("");
  const [bookPage, setBookPage] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [found, setFound] = useState<Box[]>([]);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  // Second reads of the same selection: the PDF's text layer, and a sharper OCR pass.
  const [layerText, setLayerText] = useState("");
  const [sharpText, setSharpText] = useState("");
  const sharpPage = useRef<{ n: number; canvas: HTMLCanvasElement } | null>(
    null,
  );
  // Values the DM picked from an issue's buttons, by issue message.
  const [chosen, setChosen] = useState<Record<string, number>>({});

  // The same creature in the SRD, found by the name read, settles garbled values.
  const [reference, setReference] = useState<Reference | null>(null);
  const readName = useMemo(
    () =>
      text.trim()
        ? review(text, { layerText, sharpText, knownNames }).monster.name
        : "",
    [text, layerText, sharpText, knownNames],
  );
  useEffect(() => {
    let live = true;
    if (!readName) return;
    getSrdReference(readName)
      .then((d) => {
        if (live)
          setReference(d ? toReference(d, "the SRD 5.2.1", "2024") : null);
      })
      .catch(() => live && setReference(null));
    return () => {
      live = false;
    };
  }, [readName]);
  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    return review(text, {
      layerText,
      sharpText,
      knownNames,
      chosen,
      reference,
    });
  }, [text, layerText, sharpText, knownNames, chosen, reference]);
  const issues = useMemo<ReviewIssue[]>(() => {
    if (!parsed) return [];
    // Parser notes that no math check covers (e.g. a line it couldn't place).
    const extra = parsed.warnings
      .filter((w) => w.startsWith("Text without"))
      .map((w) => ({ field: "text", message: w }));
    return [...parsed.issues, ...extra];
  }, [parsed]);
  const open = issues.filter((i) => i.fixOnly || !confirmed.has(i.message));

  async function showPage(d: PDFDocumentProxy, n: number) {
    setPageNo(n);
    const seq = ++renderSeq.current;
    setStatus(`Rendering page ${n}…`);
    const canvas = await renderPage(d, n);
    if (seq !== renderSeq.current) return;
    pageCanvas.current = canvas;
    setPageImg(canvas.toDataURL("image/jpeg", 0.85));
    setBox(null);
    const ctx = canvas.getContext("2d");
    const blocks = ctx
      ? findBlocks(
          toGray(
            ctx.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height,
          ),
        )
      : [];
    setFound(blocks);
    setStatus(
      blocks.length
        ? `Found ${blocks.length} framed box${blocks.length > 1 ? "es" : ""}. Click one, or drag your own box around a stat block.`
        : "Drag a box around one stat block.",
    );
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setStatus("Opening PDF…");
    setFileName(file.name);
    const d = await openPdf(file);
    setDoc(d);
    await showPage(d, 1);
  }

  async function addBook() {
    const res = await createBookSource(newTitle);
    if ("error" in res) return setStatus(res.error);
    setBooks((b) => [res, ...b]);
    setBookId(res.id);
    setNewTitle("");
  }

  function point(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  }

  /** append: the stat block continues from the previous page or column. */
  async function readSelection(append = false) {
    if (!pageCanvas.current || !box) return;
    setBusy(true);
    setStatus("Reading text (the first time downloads the OCR model)…");
    try {
      const { text: t, confidence: c } = await readBlock(
        pageCanvas.current,
        box,
      );
      const join = (prev: string, next: string) =>
        append && prev.trim() ? `${prev.trimEnd()}\n${next}` : next;
      const fullText = join(text, t);
      setText(fullText);
      const layer = doc
        ? join(layerText, await readLayer(doc, pageNo, box))
        : "";
      setLayerText(layer);
      if (!append) {
        setConfirmed(new Set());
        setChosen({});
      }
      setConfidence((prev) =>
        append && prev !== null ? Math.min(prev, c) : c,
      );
      // Something still needs typing or a pick: read again, sharper, as a third read.
      const first = review(fullText, { layerText: layer, knownNames });
      const unsure = first.issues.some((i) => i.fixOnly);
      let sharp = append ? sharpText : "";
      if (doc && unsure) {
        setStatus("Reading again at a higher resolution to check the misses…");
        if (sharpPage.current?.n !== pageNo)
          sharpPage.current = {
            n: pageNo,
            canvas: await renderPage(doc, pageNo, SHARP_SCALE),
          };
        sharp = join(
          sharp,
          (await readBlock(sharpPage.current.canvas, box)).text,
        );
      } else if (append && sharp) {
        // Keep the second read in step with the text: this part wasn't read sharper.
        sharp = join(sharp, t);
      }
      setSharpText(sharp);
      setStatus(
        `Read with ${Math.round(c)}% confidence. Fix or confirm each flagged item, then save.`,
      );
    } catch (err) {
      setStatus(
        `OCR failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!parsed || open.length) return;
    setBusy(true);
    const item: Monster = {
      ...applyConfirmed(parsed.monster, issues, confirmed),
      // Audit trail: how this block was read, what the tool fixed and what the DM
      // signed off on.
      import_check: {
        ocr_confidence: confidence === null ? null : Math.round(confidence),
        confirmed: issues.map((i) => i.message),
        fixed: parsed.fixes.map((f) => f.message),
      },
    };
    const p = Number.parseInt(bookPage, 10);
    if (Number.isFinite(p)) item.book_page = p;
    const res = await saveCreature(bookId, item);
    setBusy(false);
    if ("error" in res) return setStatus(`Not saved: ${res.error}`);
    setSaved((s) => [item.name, ...s]);
    setText("");
    setLayerText("");
    setSharpText("");
    setChosen({});
    setBox(null);
    setConfirmed(new Set());
    setConfidence(null);
    setStatus(`Saved ${item.name}. Drag around the next stat block.`);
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
            placeholder="New book, e.g. Monster Manual (2024)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <button type="button" className={buttonQuiet} onClick={addBook}>
            Add book
          </button>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">PDF on this computer</span>
          <input
            type="file"
            accept="application/pdf"
            className="text-sm"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          <span className="text-muted">
            The file stays on this computer. Only stat blocks you save are
            uploaded.
          </span>
        </label>
      </section>

      {status && (
        <p role="status" className="text-sm text-muted">
          {status}
        </p>
      )}

      {doc && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="flex flex-col gap-2" aria-label="Page">
            <div className="flex items-center gap-2 text-sm">
              <button
                type="button"
                className={buttonQuiet}
                disabled={pageNo <= 1}
                onClick={() => showPage(doc, pageNo - 1)}
              >
                Prev
              </button>
              <label className="flex items-center gap-1">
                Page
                <input
                  className={`${input} w-20 tabular-nums`}
                  type="number"
                  min={1}
                  max={doc.numPages}
                  value={pageNo}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (n >= 1 && n <= doc.numPages) showPage(doc, n);
                  }}
                />
                <span className="text-muted tabular-nums">
                  / {doc.numPages}
                </span>
              </label>
              <button
                type="button"
                className={buttonQuiet}
                disabled={pageNo >= doc.numPages}
                onClick={() => showPage(doc, pageNo + 1)}
              >
                Next
              </button>
              <span className="truncate text-muted">{fileName}</span>
            </div>
            {pageImg && (
              <div
                className="relative cursor-crosshair touch-none select-none overflow-hidden rounded-md border border-border"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = point(e);
                  setBox(null);
                }}
                onPointerMove={(e) => {
                  if (!drag.current) return;
                  const p = point(e);
                  const s = drag.current;
                  setBox({
                    x: Math.min(s.x, p.x),
                    y: Math.min(s.y, p.y),
                    w: Math.abs(p.x - s.x),
                    h: Math.abs(p.y - s.y),
                  });
                }}
                onPointerUp={() => {
                  drag.current = null;
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local canvas render */}
                <img
                  src={pageImg}
                  alt={`Page ${pageNo}`}
                  className="block w-full"
                  draggable={false}
                />
                {found.map((b, n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Use found box ${n + 1}`}
                    className="absolute border-2 border-dashed border-accent/70 hover:bg-accent-soft/30"
                    style={{
                      left: `${b.x * 100}%`,
                      top: `${b.y * 100}%`,
                      width: `${b.w * 100}%`,
                      height: `${b.h * 100}%`,
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setBox(b)}
                  />
                ))}
                {box && (
                  <div
                    className="pointer-events-none absolute border-2 border-accent bg-accent-soft/40"
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                    }}
                  />
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={button}
                disabled={!box || box.w < 0.05 || box.h < 0.05 || busy}
                onClick={() => readSelection(false)}
              >
                Read selection
              </button>
              <button
                type="button"
                className={buttonQuiet}
                disabled={
                  !box || box.w < 0.05 || box.h < 0.05 || busy || !text.trim()
                }
                onClick={() => readSelection(true)}
              >
                Add to text (block continues)
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-3" aria-label="Review">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Text read from the page</span>
              <textarea
                className={`${input} min-h-64 py-2 font-mono sm:text-sm`}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Select a stat block and press Read selection. Fix typos here; the preview updates as you type."
              />
            </label>
            {parsed && <Preview monster={parsed.monster} />}
            {parsed && parsed.fixes.length > 0 && (
              <Fixed fixes={parsed.fixes} />
            )}
            {parsed && (
              <Checks
                issues={issues}
                confirmed={confirmed}
                onChoose={(msg, n) => setChosen((c) => ({ ...c, [msg]: n }))}
                onToggle={(msg) =>
                  setConfirmed((prev) => {
                    const next = new Set(prev);
                    if (next.has(msg)) next.delete(msg);
                    else next.add(msg);
                    return next;
                  })
                }
              />
            )}
            <div className="flex items-end gap-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Book page</span>
                <input
                  className={`${input} w-24 tabular-nums`}
                  inputMode="numeric"
                  value={bookPage}
                  onChange={(e) => setBookPage(e.target.value)}
                />
              </label>
              <button
                type="button"
                className={button}
                disabled={
                  !parsed?.monster.name || !bookId || busy || open.length > 0
                }
                onClick={save}
              >
                Save to book
              </button>
            </div>
            {parsed && open.length > 0 && (
              <p className="text-sm text-warn">
                {open.length} item{open.length > 1 ? "s" : ""} to fix or confirm
                before saving.
              </p>
            )}
            {saved.length > 0 && (
              <p className="text-sm text-muted">
                Saved this session: {saved.join(", ")}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Preview({ monster: m }: { monster: Monster }) {
  const stats = [
    ["STR", m.strength],
    ["DEX", m.dexterity],
    ["CON", m.constitution],
    ["INT", m.intelligence],
    ["WIS", m.wisdom],
    ["CHA", m.charisma],
  ] as const;
  const crText =
    m.challenge_rating === null ? "?" : formatCr(m.challenge_rating);
  return (
    <div className={`${card} flex flex-col gap-2 text-sm`} aria-label="Preview">
      <div>
        <p className="text-base font-semibold">{m.name || "Unnamed"}</p>
        <p className="text-muted italic">
          {m.size} {m.type}, {m.alignment}
        </p>
      </div>
      <p className="tabular-nums">
        AC {m.armor_class[0]?.value ?? "?"} · HP {m.hit_points ?? "?"}
        {m.hit_dice && ` (${m.hit_dice})`} · CR {crText}
        {m.xp !== null && ` (${m.xp.toLocaleString("en-US")} XP)`}
      </p>
      <p className="grid grid-cols-6 gap-1 font-mono tabular-nums">
        {stats.map(([k, v]) => (
          <span key={k}>
            {k} {v ?? "?"}
          </span>
        ))}
      </p>
      <p className="text-muted">
        {m.special_abilities.length} traits · {m.actions.length} actions ·{" "}
        {m.bonus_actions.length} bonus · {m.reactions.length} reactions ·{" "}
        {m.legendary_actions.length} legendary
      </p>
    </div>
  );
}

/** Each flagged item needs a fix in the text (it disappears) or a tick after checking the book. */
/** What the tool filled in or corrected on its own, with the reason for each. */
function Fixed({ fixes }: { fixes: Fix[] }) {
  return (
    <details
      className={`${card} flex flex-col gap-1 text-sm`}
      aria-label="Fixed automatically"
    >
      <summary className="cursor-pointer font-medium">
        Fixed automatically ({fixes.length})
      </summary>
      <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-muted">
        {fixes.map((f) => (
          <li key={f.message}>{f.message}</li>
        ))}
      </ul>
    </details>
  );
}

function Checks({
  issues,
  confirmed,
  onToggle,
  onChoose,
}: {
  issues: ReviewIssue[];
  confirmed: Set<string>;
  onToggle: (message: string) => void;
  onChoose: (message: string, choice: number) => void;
}) {
  if (!issues.length)
    return (
      <p className="text-sm text-good" aria-label="Checks">
        Every number passed the math checks.
      </p>
    );
  return (
    <fieldset
      className={`${card} flex flex-col gap-2 text-sm`}
      aria-label="Checks"
    >
      <legend className="px-1 font-medium">Check these against the book</legend>
      {issues.map((i) => (
        <label key={i.message} className="flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            disabled={i.fixOnly}
            checked={!i.fixOnly && confirmed.has(i.message)}
            onChange={() => onToggle(i.message)}
          />
          <span className="flex flex-col gap-1">
            <span
              className={
                !i.fixOnly && confirmed.has(i.message)
                  ? "text-muted"
                  : "text-warn"
              }
            >
              {i.message}
              {i.fixOnly &&
                (i.choices?.length
                  ? " Pick what the book shows, or fix it in the text."
                  : " Fix it in the text; it can't be ticked.")}
            </span>
            {i.choices && i.choices.length > 0 && (
              <span className="flex flex-wrap gap-2">
                {i.choices.map((c, n) => (
                  <button
                    key={c.label}
                    type="button"
                    className={buttonQuiet}
                    onClick={(e) => {
                      e.preventDefault();
                      onChoose(i.message, n);
                    }}
                  >
                    {c.label}
                  </button>
                ))}
              </span>
            )}
          </span>
        </label>
      ))}
      <p className="text-muted">
        Fix the text above and the item goes away, tap the value the book shows,
        or tick it if the book really says that.
      </p>
    </fieldset>
  );
}

function formatCr(cr: number): string {
  return cr === 0.125
    ? "1/8"
    : cr === 0.25
      ? "1/4"
      : cr === 0.5
        ? "1/2"
        : String(cr);
}

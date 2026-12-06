// Browser-only PDF rendering and OCR for "Import my PDFs" (F-12.09).
// Everything runs on the DM's own machine: the PDF never leaves the browser.
// Only the stat blocks they accept are sent to the database.

import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Worker as OcrWorker } from "tesseract.js";
import { toGray, type Gray } from "./find-blocks";
import { pageGutter, prepareForOcr } from "./ocr-prep";
import { linesInBox, ocrLines, type LayerItem } from "./layer-text";

/** Render scale for OCR. Scanned books are ~130 dpi; 2.5x gives tesseract enough pixels. */
export const RENDER_SCALE = 2.5;

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({ data }).promise;
}

/** Scale of the sharper second OCR pass (300 dpi), used when the first read misses. */
export const SHARP_SCALE = 300 / 72;

export async function renderPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  scale = RENDER_SCALE,
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/** A selection in fractions of the page (0..1), so it survives any display size. */
export type Box = { x: number; y: number; w: number; h: number };

/**
 * The PDF's own text layer inside a selection, or "" when the page has none. Many
 * scanned books carry one, made by OCR of the original high-resolution scan.
 */
export async function readLayer(
  doc: PDFDocumentProxy,
  pageNumber: number,
  box: Box,
): Promise<string> {
  return linesInBox(await layerItems(doc, pageNumber), box);
}

/** Every run of text in the page's text layer, with its box as page fractions. */
export async function layerItems(
  doc: PDFDocumentProxy,
  pageNumber: number,
): Promise<LayerItem[]> {
  const { Util } = await import("pdfjs-dist");
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items: LayerItem[] = [];
  for (const it of content.items) {
    if (!("str" in it) || !it.str.trim()) continue;
    const t = Util.transform(viewport.transform, it.transform);
    const h = Math.hypot(t[2], t[3]) || it.height;
    items.push({
      str: it.str,
      x: t[4] / viewport.width,
      y: (t[5] - h) / viewport.height,
      w: (it.width * viewport.scale) / viewport.width,
      h: h / viewport.height,
    });
  }
  return items;
}

/** A selection as a small JPEG, to show beside the questions in the review queue. */
export function snapshot(
  page: HTMLCanvasElement,
  box: Box,
  maxWidth = 640,
): string {
  const c = crop(page, box);
  const k = Math.min(1, maxWidth / c.width);
  const out = document.createElement("canvas");
  out.width = Math.round(c.width * k);
  out.height = Math.round(c.height * k);
  out.getContext("2d")?.drawImage(c, 0, 0, out.width, out.height);
  for (const q of [0.7, 0.5, 0.35]) {
    const url = out.toDataURL("image/jpeg", q);
    if (url.length < 590_000) return url;
  }
  return "";
}

export function crop(source: HTMLCanvasElement, box: Box): HTMLCanvasElement {
  const sx = Math.round(box.x * source.width);
  const sy = Math.round(box.y * source.height);
  const sw = Math.max(1, Math.round(box.w * source.width));
  const sh = Math.max(1, Math.round(box.h * source.height));
  const out = document.createElement("canvas");
  out.width = sw;
  out.height = sh;
  out.getContext("2d")?.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

let worker: Promise<OcrWorker> | null = null;

function getWorker(): Promise<OcrWorker> {
  worker ??= import("tesseract.js").then(({ createWorker }) =>
    // Self-hosted copies (scripts/copy-ocr-assets.mjs): no CDN, and they work offline later.
    createWorker("eng", 1, {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr",
      langPath: "/ocr",
    }),
  );
  return worker;
}

export async function readText(
  canvas: HTMLCanvasElement,
): Promise<{ text: string; confidence: number }> {
  const w = await getWorker();
  const { data } = await w.recognize(canvas);
  return { text: data.text, confidence: data.confidence };
}

function grayToCanvas(g: Gray): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = g.width;
  c.height = g.height;
  const ctx = c.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(g.width, g.height);
    for (let i = 0; i < g.data.length; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = g.data[i];
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  return c;
}

/**
 * Reads one stat block: crops it, erases ruled lines, splits a two-column block at its
 * gutter, and OCRs each column in order. Same steps as the accuracy benchmark.
 */
export async function readBlock(
  page: HTMLCanvasElement,
  box: Box,
): Promise<{ text: string; confidence: number }> {
  const c = crop(page, box);
  const ctx = c.getContext("2d");
  if (!ctx) return readText(c);
  const gray = toGray(
    ctx.getImageData(0, 0, c.width, c.height).data,
    c.width,
    c.height,
  );
  const parts = prepareForOcr(gray, box.w > 0.6);
  const reads = [];
  for (const part of parts) reads.push(await readText(grayToCanvas(part)));
  return {
    text: reads.map((r) => r.text).join("\n"),
    confidence: Math.min(...reads.map((r) => r.confidence)),
  };
}

/** A page with no text layer (a photographed book) read whole, one column at a time,
 * as line items in place of one. Slower than the layer: a few seconds a page. */
export async function ocrPageItems(
  page: HTMLCanvasElement,
): Promise<LayerItem[]> {
  const w = await getWorker();
  const ctx = page.getContext("2d");
  const gutter = ctx
    ? pageGutter(
        toGray(
          ctx.getImageData(0, 0, page.width, page.height).data,
          page.width,
          page.height,
        ),
      )
    : Math.round(page.width / 2);
  const out: LayerItem[] = [];
  for (const [x0, x1] of [
    [0, gutter],
    [gutter, page.width],
  ]) {
    const col = crop(page, {
      x: x0 / page.width,
      y: 0,
      w: (x1 - x0) / page.width,
      h: 1,
    });
    const { data } = await w.recognize(col, {}, { blocks: true });
    out.push(
      ...ocrLines(
        data.blocks as Parameters<typeof ocrLines>[0],
        col.width,
        col.height,
        { x: x0, pageWidth: page.width },
      ),
    );
  }
  return out;
}

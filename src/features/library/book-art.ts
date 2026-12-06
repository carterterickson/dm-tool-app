"use client";

// Keeps one picture cut from a book page: a WebP in the DM's private "book-art" bucket for
// the picture library, plus a small copy on the matched entry. The PDF never leaves the browser.

import { browserClient } from "@/lib/supabase/browser";
import { MAX_IMAGE_CHARS } from "@/features/compendium/entry";
import { recordBookArt } from "./actions";
import { crop, type Box } from "./ocr";

/** Longest edge kept in the library; enough for a TV or a handout. */
const LIBRARY_EDGE = 1600;

function scaled(source: HTMLCanvasElement, edge: number): HTMLCanvasElement {
  const k = Math.min(1, edge / Math.max(source.width, source.height));
  if (k === 1) return source;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(source.width * k));
  out.height = Math.max(1, Math.round(source.height * k));
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, out.width, out.height);
  return out;
}

const webp = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) =>
        b ? resolve(b) : reject(new Error("This browser can't save pictures.")),
      "image/webp",
      q,
    ),
  );

/** The entry's own copy: small enough to live on the entry row. */
export function entryPicture(c: HTMLCanvasElement): string | null {
  for (const [edge, q] of [
    [640, 0.8],
    [480, 0.72],
    [360, 0.65],
  ] as const) {
    const url = scaled(c, edge).toDataURL("image/webp", q);
    if (url.startsWith("data:image/webp") && url.length <= MAX_IMAGE_CHARS)
      return url;
  }
  return null;
}

let me: Promise<string | null> | null = null;
const userId = () =>
  (me ??= browserClient()
    .auth.getUser()
    .then(({ data }) => data.user?.id ?? null));

export type KeptArt = "kept" | "duplicate";

export async function keepBookArt(a: {
  page: HTMLCanvasElement;
  box: Box;
  sourceId: string;
  title: string;
  pdfPage: number;
  bookPage: number | null;
  entryId: string | null;
  queueId: string | null;
}): Promise<KeptArt> {
  const owner = await userId();
  if (!owner) throw new Error("Sign in first.");
  const cut = crop(a.page, a.box);
  const big = scaled(cut, LIBRARY_EDGE);
  const blob = await webp(big, 0.85);
  const id = crypto.randomUUID();
  const path = `${owner}/${a.sourceId}/${id}.webp`;
  const storage = browserClient().storage.from("book-art");
  const up = await storage.upload(path, blob, {
    contentType: "image/webp",
    upsert: false,
  });
  if (up.error) throw new Error(up.error.message);
  const res = await recordBookArt({
    id,
    sourceId: a.sourceId,
    path,
    title: a.title,
    pdfPage: a.pdfPage,
    bookPage: a.bookPage,
    width: big.width,
    height: big.height,
    bytes: blob.size,
    entryId: a.entryId,
    queueId: a.queueId,
    picture: a.entryId || a.queueId ? entryPicture(cut) : null,
  });
  if ("error" in res) {
    await storage.remove([path]);
    throw new Error(res.error);
  }
  if ("duplicate" in res) {
    await storage.remove([path]);
    return "duplicate";
  }
  return "kept";
}

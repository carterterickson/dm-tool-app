"use client";

// Redo an entry's book picture by hand: draw a box on the kept book page. Fixes a crop that
// cut off part of the drawing (a chain, a claw) and splits drawings that overlap on the page,
// one entry at a time.

import { useRouter } from "next/navigation";
import { useRef, useState, type PointerEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet } from "@/components/ui/styles";
import { useToast } from "@/components/ui/toast";
import { keepBookArt } from "./book-art";
import type { FixPage } from "./data";
import type { Box } from "./ocr";

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function FixPicture({ entryId, name, sourceId, pages }: { entryId: string; name: string; sourceId: string; pages: FixPage[] }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const router = useRouter();
  const toast = useToast();
  const page = pages[at];

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const p = point(e);
    const s = start.current;
    setBox({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };

  async function save() {
    if (!box || !page) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await (await fetch(page.src)).blob();
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      canvas.getContext("2d")!.drawImage(bmp, 0, 0);
      await keepBookArt({ page: canvas, box, sourceId, title: name, pdfPage: page.pdfPage, bookPage: page.bookPage, entryId, queueId: null, replace: true });
      setOpen(false);
      setBox(null);
      toast(`New picture saved on ${name}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That picture couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  const big = box && box.w > 0.03 && box.h > 0.03;
  return (
    <>
      <button type="button" className="font-medium text-accent underline-offset-2 hover:underline" onClick={() => setOpen(true)}>
        Fix picture
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Fix the picture of ${name}`}
        footer={
          <>
            <button type="button" className={buttonQuiet} onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className={button} disabled={!big || busy} onClick={save}>
              {busy ? "Saving…" : "Use this picture"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            Drag a box around {name} on the page. Take in all of it, chains and edges too. Only this entry gets the new picture.
          </p>
          {pages.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Page">
              {pages.map((p, i) => (
                <button
                  key={p.pdfPage}
                  type="button"
                  aria-pressed={i === at}
                  className={i === at ? button : buttonQuiet}
                  onClick={() => {
                    setAt(i);
                    setBox(null);
                  }}
                >
                  Page {p.bookPage ?? p.pdfPage}
                </button>
              ))}
            </div>
          )}
          {page && (
            <div
              className="relative mx-auto touch-none select-none overflow-hidden rounded-md border border-border"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = point(e);
                setBox(null);
              }}
              onPointerMove={drag}
              onPointerUp={(e) => {
                drag(e);
                start.current = null;
              }}
              data-testid="fix-page"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a private signed URL; next/image can't fetch it */}
              <img src={page.src} alt={`Book page ${page.bookPage ?? page.pdfPage}`} draggable={false} className="block h-auto max-h-[min(45vh,26rem)] w-auto max-w-full" />
              {box && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute border-2 border-accent shadow-[0_0_0_9999px_rgb(0_0_0/0.45)]"
                  style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }}
                />
              )}
            </div>
          )}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        </div>
      </Dialog>
    </>
  );
}

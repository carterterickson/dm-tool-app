"use client";

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { buttonQuiet } from "@/components/ui/styles";

const small = buttonQuiet.replace("px-4", "px-3");
export const BORDERS = { party: "#3b6fd1", ally: "#2f8f6a", foe: "#b23a3a", neutral: "#c9a227" } as const;
export type Border = keyof typeof BORDERS;

type Crop = { x: number; y: number; zoom: number };

/** Output sizes: tokens are 400 px round; portraits are 600 × 800. */
const OUT = { token: { w: 400, h: 400 }, portrait: { w: 600, h: 800 } } as const;

/**
 * Portrait crop and token maker (F-09.02): drag to frame the face, zoom with the slider,
 * pick a border color by allegiance, then save a round token or a 3:4 portrait.
 */
export function TokenMaker({ src, name, onSave, onClose }: { src: string; name: string; onSave: (file: File, kind: "token" | "portrait") => Promise<void>; onClose: () => void }) {
  const [kind, setKind] = useState<"token" | "portrait">("token");
  const [border, setBorder] = useState<Border>("neutral");
  const [crop, setCrop] = useState<Crop>({ x: 0.5, y: 0.35, zoom: 1 });
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);

  useEffect(() => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => setImg(el);
    el.src = src;
  }, [src]);

  useEffect(() => {
    if (img && canvas.current) render(canvas.current, img, crop, kind, border, 0.6);
  }, [img, crop, kind, border]);

  const down = (e: RPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop };
  };
  const move = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || !img) return;
    const r = e.currentTarget.getBoundingClientRect();
    const view = viewBox(img, d.crop, kind);
    setCrop({
      ...d.crop,
      x: clamp(d.crop.x - ((e.clientX - d.x) / r.width) * (view.w / img.naturalWidth), 0, 1),
      y: clamp(d.crop.y - ((e.clientY - d.y) / r.height) * (view.h / img.naturalHeight), 0, 1),
    });
  };

  async function save() {
    if (!img) return;
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      render(c, img, crop, kind, border, 1);
      const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not make the image"))), "image/webp", 0.88));
      await onSave(new File([blob], `${name} ${kind}.webp`, { type: "image/webp" }), kind);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Token maker" className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="flex items-center gap-2">
        {(["token", "portrait"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`${small} ${kind === k ? "!border-accent !bg-accent-soft" : ""}`}>
            {k === "token" ? "Round token" : "Portrait"}
          </button>
        ))}
      </div>
      <canvas
        ref={canvas}
        aria-label="Crop preview, drag to move"
        className={`mx-auto touch-none cursor-grab bg-surface-2 ${kind === "token" ? "aspect-square w-60" : "aspect-[3/4] w-48"}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
      />
      <label className="flex items-center gap-2 text-xs text-muted">
        Zoom
        <input type="range" aria-label="Zoom" min={1} max={6} step={0.05} value={crop.zoom} onChange={(e) => setCrop({ ...crop, zoom: Number(e.target.value) })} className="flex-1" />
      </label>
      {kind === "token" && (
        <div className="flex items-center gap-2 text-xs text-muted" role="group" aria-label="Border">
          Border
          {(Object.keys(BORDERS) as Border[]).map((b) => (
            <button key={b} type="button" aria-label={`${b} border`} aria-pressed={border === b} onClick={() => setBorder(b)} className={`size-7 rounded-full border-4 ${border === b ? "ring-2 ring-accent" : ""}`} style={{ borderColor: BORDERS[b] }} />
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" className={small} disabled={!img || busy} onClick={save}>
          {busy ? "Saving…" : kind === "token" ? "Save token" : "Save portrait"}
        </button>
        <button type="button" className={small} onClick={onClose}>
          Cancel
        </button>
      </div>
    </section>
  );
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The source rectangle (image pixels) for a crop. */
export function viewBox(img: { naturalWidth: number; naturalHeight: number }, c: Crop, kind: "token" | "portrait") {
  const aspect = OUT[kind].w / OUT[kind].h;
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  let h = Math.min(H, W / aspect) / c.zoom;
  let w = h * aspect;
  if (w > W) {
    w = W;
    h = w / aspect;
  }
  const x = clamp(c.x * W - w / 2, 0, W - w);
  const y = clamp(c.y * H - h / 2, 0, H - h);
  return { x, y, w, h };
}

function render(canvas: HTMLCanvasElement, img: HTMLImageElement, c: Crop, kind: "token" | "portrait", border: Border, scale: number) {
  const { w: OW, h: OH } = OUT[kind];
  canvas.width = Math.round(OW * scale);
  canvas.height = Math.round(OH * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, OW, OH);
  const v = viewBox(img, c, kind);
  if (kind === "token") {
    const ring = 22;
    ctx.save();
    ctx.beginPath();
    ctx.arc(OW / 2, OH / 2, OW / 2 - ring / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, v.x, v.y, v.w, v.h, 0, 0, OW, OH);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(OW / 2, OH / 2, OW / 2 - ring / 2, 0, Math.PI * 2);
    ctx.lineWidth = ring;
    ctx.strokeStyle = BORDERS[border];
    ctx.stroke();
  } else {
    ctx.drawImage(img, v.x, v.y, v.w, v.h, 0, 0, OW, OH);
  }
}

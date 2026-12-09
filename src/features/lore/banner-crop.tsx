"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet } from "@/components/ui/styles";
import { setPictureFocus } from "@/features/assets/actions";
import { BannerFigure } from "./banner-image";
import { WIDE, clampFocus, cover, cutShares, defaultFocus, dragFocus, offsetFor } from "./frame";

export type Framing = { assetId: string; focusY: number | null; askToFrame: boolean };

/**
 * The lore banner plus its crop panel (Carter, card #423). When an AI picture lands on an entry, the
 * panel pops up: the bright box is the banner as this screen shows it, the dimmed parts get cut off,
 * and the DM drags the picture up or down, then confirms. "Adjust crop" on the banner reopens it.
 */
export function FramedBanner({ src, alt, heightClass, framing }: { src: string; alt: string; heightClass: string; framing: Framing }) {
  const router = useRouter();
  const [focus, setFocus] = useState<number | null>(framing.focusY);
  const [ask, setAsk] = useState(framing.askToFrame);
  const [open, setOpen] = useState(false);
  const [frame, setFrame] = useState<{ aspect: number; cover: number } | null>(null);
  const figure = useRef<HTMLDivElement>(null);

  // Measure the real banner (and the name card over it), so the panel shows exactly what this screen shows.
  const measure = useCallback(() => {
    const fig = figure.current?.querySelector<HTMLElement>("[data-banner-frame]");
    if (!fig) return;
    const r = fig.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const card = document.querySelector<HTMLElement>("[data-banner-cover]")?.getBoundingClientRect();
    const covered = card ? Math.min(Math.max((r.bottom - card.top) / r.height, 0), 0.6) : 0;
    setFrame({ aspect: r.width / r.height, cover: covered });
  }, []);
  const show = useCallback(() => {
    measure();
    setOpen(true);
  }, [measure]);

  // A new AI picture asks once, as soon as nothing else (like the Pictures dialog) is open.
  useEffect(() => {
    if (!ask || open) return;
    const t = setInterval(() => {
      if (!document.querySelector("dialog[open]")) {
        clearInterval(t);
        show();
      }
    }, 400);
    return () => clearInterval(t);
  }, [ask, open, show]);

  const save = async (f: number) => {
    await setPictureFocus({ assetId: framing.assetId, focusY: f });
    setFocus(f);
    setAsk(false);
    router.refresh();
  };

  return (
    <div ref={figure}>
      <BannerFigure src={src} alt={alt} heightClass={heightClass} focusY={focus}>
        <button type="button" onClick={show} className="absolute top-2 right-2 inline-flex min-h-9 items-center gap-1.5 rounded-md border border-white/30 bg-black/55 px-3 text-sm font-semibold text-white shadow-sm backdrop-blur-sm hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white">
          <CropIcon /> Adjust crop
        </button>
      </BannerFigure>
      {open && <CropPanel src={src} alt={alt} start={focus} frame={frame ?? { aspect: 3, cover: 0 }} first={ask} onSave={save} onClose={() => setOpen(false)} />}
    </div>
  );
}

function CropPanel({ src, alt, start, frame, first, onSave, onClose }: { src: string; alt: string; start: number | null; frame: { aspect: number; cover: number }; first: boolean; onSave: (f: number) => Promise<void>; onClose: () => void }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(start);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; from: number } | null>(null);
  const slider = useRef<HTMLDivElement>(null);
  // The dialog focuses its close button when it opens; the picture is the one control, so arrows work right away.
  useEffect(() => {
    const t = setTimeout(() => slider.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const i = new Image();
    i.onload = () => setRatio(i.naturalWidth / i.naturalHeight);
    i.src = src;
  }, [src]);

  const f = focus ?? defaultFocus(ratio);
  // The frame fills the panel's width; if a tall frame would push the panel off a short screen, it shrinks.
  const cap = typeof window === "undefined" ? 380 : Math.min(380, window.innerHeight * 0.5);
  const frameW = Math.min(width, cap * frame.aspect);
  const frameH = frameW / frame.aspect;
  const c = ratio ? cover(ratio, frameW, frameH) : { w: frameW, h: frameH, overflow: 0 };
  const margin = Math.max(0, Math.min(c.overflow, (cap - frameH) / 2, frameH * 1.2));
  const stageH = frameH + margin * 2;
  const top = margin - offsetFor(f, c.overflow);
  const cut = cutShares(f, c.overflow, c.h);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const set = (n: number) => setFocus(clampFocus(n));

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, from: f };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) setFocus(dragFocus(drag.current.from, e.clientY - drag.current.y, c.overflow));
  };
  const up = () => {
    drag.current = null;
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowUp: 2, ArrowDown: -2, PageUp: 10, PageDown: -10 }[e.key];
    // Arrow up moves the picture up, which shows more of its bottom.
    if (step !== undefined) set(f - step);
    else if (e.key === "Home") set(0);
    else if (e.key === "End") set(100);
    else return;
    e.preventDefault();
  };

  const finish = async (value: number) => {
    setBusy(true);
    setError("");
    try {
      await onSave(value);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the crop.");
      setBusy(false);
    }
  };
  // Closing a first-time panel keeps the picture where it is and stops asking.
  const cancel = () => (first && !busy ? void finish(start ?? defaultFocus(ratio)) : onClose());

  return (
    <Dialog
      open
      onClose={cancel}
      title="Crop the banner picture"
      footer={
        <>
          <button type="button" className={`${buttonQuiet} mr-auto`} disabled={busy || c.overflow <= 0} onClick={() => set(defaultFocus(ratio))}>
            Reset
          </button>
          <button type="button" className={buttonQuiet} disabled={busy} onClick={cancel}>
            Cancel
          </button>
          <button type="button" className={button} disabled={busy || !ratio} onClick={() => finish(f)}>
            {busy ? "Saving…" : "Confirm"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{c.overflow > 0 || !ratio ? "Drag the picture up or down. The bright box is what shows on the page; the dimmed parts get cut off." : "This picture fits the banner’s height, so nothing is cut off top or bottom."}</p>
        <div ref={stage} className="w-full">
          <div
            ref={slider}
            role="slider"
            tabIndex={0}
            aria-label="Picture position in the banner"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(f)}
            aria-valuetext={`${pct(cut.top)} cut off the top, ${pct(cut.bottom)} off the bottom`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={key}
            className={`relative mx-auto touch-none overflow-hidden rounded-lg bg-surface-2 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${c.overflow > 0 ? "cursor-grab active:cursor-grabbing" : ""}`}
            style={{ width: frameW || "100%", height: stageH || 160 }}
          >
            {ratio && (
              // eslint-disable-next-line @next/next/no-img-element -- signed Storage link
              <img src={src} alt={alt} draggable={false} className="pointer-events-none absolute max-w-none" style={{ width: c.w, height: c.h, top: top, left: (frameW - c.w) / 2 }} />
            )}
            {/* Dimmed: cut off. The frame's own box stays bright. */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bg-black/60" style={{ height: margin }} />
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/60" style={{ height: margin }} />
            {margin >= 24 && (
              <>
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1 text-center text-xs font-semibold text-white">
                  Cut off · {pct(cut.top)}
                </span>
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-1 text-center text-xs font-semibold text-white">
                  Cut off · {pct(cut.bottom)}
                </span>
              </>
            )}
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 overflow-hidden rounded-md border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]" style={{ top: margin, height: frameH }}>
              <span className={`hero-fade absolute inset-x-0 bottom-0 ${ratio && ratio >= WIDE ? "h-1/3" : "h-1/2"}`} />
              {frame.cover > 0.05 && (
                <span className="absolute inset-x-3 bottom-0 flex items-center justify-center rounded-t-md border border-b-0 border-dashed border-white/80 bg-black/25 text-[11px] font-medium text-white" style={{ height: `${frame.cover * 100}%` }}>
                  Name card covers this
                </span>
              )}
            </span>
          </div>
        </div>
        <p className="text-xs text-muted">Shows the banner at this screen’s size. Wider or narrower screens keep the same spot in view.</p>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function CropIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2v14a2 2 0 0 0 2 2h14" />
      <path d="M18 22V8a2 2 0 0 0-2-2H2" />
    </svg>
  );
}

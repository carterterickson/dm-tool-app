"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { reviewList } from "./actions";
import type { NoteItem, ReviewItem } from "./format";
import { setPanelMode, type PanelMode } from "./panel-state";
import { ReviewList } from "./review-list";

type Data = { items: ReviewItem[]; done: ReviewItem[]; notes: NoteItem[]; repo: string; at: number };

const icon = `${buttonQuiet} !px-2.5`;

/** Laptop panel width in px: Carter drags the left edge; remembered in this browser. */
const WIDTH_KEY = "review-panel-width";
const DEFAULT_WIDTH = 416;
const clampWidth = (w: number) => Math.round(Math.min(Math.max(w, 320), Math.max(320, Math.min(1100, window.innerWidth - 320))));
function savedWidth(): number {
  try {
    const v = Number(localStorage.getItem(WIDTH_KEY));
    return v > 0 ? clampWidth(v) : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
}
/** The page's right padding and the aside both read this variable (globals.css). */
function applyWidth(w: number) {
  document.documentElement.style.setProperty("--review-panel-w", `${w}px`);
}

/**
 * The Review list as a panel that floats over the app, so Carter can try a page and
 * answer its review item at the same time. Laptop: a column on the right that pushes
 * the page aside on wide screens. Phone: a bottom sheet with peek, half and full heights.
 * It lives in the root layout, so it stays open (and keeps what he typed) between pages.
 */
export function ReviewPanel({ mode, waiting, onWaiting, onNote }: { mode: PanelMode; waiting: number; onWaiting: (n: number) => void; onNote: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, start] = useTransition();

  const load = () =>
    start(async () => {
      const r = await reviewList();
      if (!r.ok) return setError(r.error);
      setError(null);
      setData({ items: r.items, done: r.done, notes: r.notes, repo: r.repo, at: Date.now() });
      onWaiting(r.items.filter((i) => i.state === "waiting").length);
    });

  useEffect(() => {
    if (!data && !loading) load();
    // Load once per mount; Refresh reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wide screens: make room so the panel covers nothing, at the width Carter last chose.
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const drag = useRef<{ x: number; w: number } | null>(null);
  useEffect(() => {
    const w = savedWidth();
    applyWidth(w);
    setWidth(w); // eslint-disable-line react-hooks/set-state-in-effect -- read once from localStorage after mount
    document.documentElement.dataset.reviewPanel = "";
    return () => {
      delete document.documentElement.dataset.reviewPanel;
      document.documentElement.style.removeProperty("--review-panel-w");
    };
  }, []);
  const resize = (w: number, save = false) => {
    const c = clampWidth(w);
    applyWidth(c);
    setWidth(c);
    if (save)
      try {
        localStorage.setItem(WIDTH_KEY, String(c));
      } catch {
        /* blocked storage: the width lasts until reload */
      }
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, w: width };
    document.documentElement.style.cursor = "col-resize";
    document.documentElement.style.userSelect = "none";
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) resize(drag.current.w + drag.current.x - e.clientX);
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    document.documentElement.style.cursor = "";
    document.documentElement.style.userSelect = "";
    resize(width, true);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 96 : 32;
    if (e.key === "ArrowLeft") resize(width + step, true);
    else if (e.key === "ArrowRight") resize(width - step, true);
    else return;
    e.preventDefault();
  };

  const phoneSize = mode === "full" ? "h-[92dvh]" : mode === "peek" ? "h-auto" : "h-[55dvh]";

  return (
    <aside
      aria-label="Review panel"
      className={`fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-2xl border-t border-border bg-bg shadow-[0_-8px_30px_rgb(0_0_0/0.25)] ${phoneSize} sm:inset-x-auto sm:top-0 sm:right-0 sm:h-auto sm:w-[var(--review-panel-w,26rem)] sm:max-w-[calc(100vw-2rem)] sm:overflow-visible sm:rounded-none sm:border-t-0 sm:border-l sm:shadow-xl`}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize the review panel"
        aria-valuenow={width}
        aria-valuemin={320}
        tabIndex={0}
        title="Drag to resize. Double-click to reset."
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={() => resize(DEFAULT_WIDTH, true)}
        onKeyDown={onKey}
        className="group absolute inset-y-0 -left-1.5 z-10 hidden w-3 cursor-col-resize touch-none focus-visible:outline-none sm:block"
      >
        <span className="absolute inset-y-0 left-1.5 w-px bg-transparent transition-colors group-hover:w-0.5 group-hover:bg-accent group-focus-visible:w-0.5 group-focus-visible:bg-accent group-active:bg-accent" />
      </div>
      <header className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
        <button
          type="button"
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left sm:pointer-events-none sm:min-h-9"
          onClick={() => setPanelMode(mode === "peek" ? "open" : mode === "open" ? "full" : "peek")}
          aria-label={mode === "peek" ? "Show the review list" : mode === "open" ? "Make the review list taller" : "Shrink the review list"}
        >
          <span aria-hidden className="text-muted sm:hidden">
            {mode === "full" ? "▾" : "▴"}
          </span>
          <span className="font-semibold">Review</span>
          {waiting > 0 && (
            <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-xs whitespace-nowrap text-accent-text">
              {waiting}
              <span className="max-sm:sr-only"> waiting</span>
            </span>
          )}
        </button>
        <button type="button" className={icon} onClick={onNote}>
          ✎ Note
        </button>
        <button type="button" className={icon} onClick={load} disabled={loading} aria-label="Refresh the review list">
          <span aria-hidden className={loading ? "inline-block animate-spin" : ""}>
            ↻
          </span>
        </button>
        <Link href="/review" className={`${icon} max-sm:!hidden`} onClick={() => setPanelMode(null)}>
          Full page
        </Link>
        <button type="button" className={icon} onClick={() => setPanelMode(null)} aria-label="Close the review panel">
          ✕
        </button>
      </header>
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${mode === "peek" ? "hidden sm:block" : ""}`}>
        {error ? (
          <p role="alert" className="rounded-lg border border-bad p-4 text-sm text-bad">
            {error}
          </p>
        ) : !data ? (
          <p className="p-6 text-center text-sm text-muted">Loading review list…</p>
        ) : (
          <ReviewList key={data.at} items={data.items} done={data.done} notes={data.notes} repo={data.repo} onWaiting={onWaiting} />
        )}
      </div>
    </aside>
  );
}

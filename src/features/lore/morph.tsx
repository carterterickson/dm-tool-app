"use client";

import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";

/**
 * Card-to-page morph (personality idea #23). The lore page streams in behind a loading
 * skeleton, so the browser's shared-element view transition never sees the card and the
 * banner together. Instead the card remembers where its picture was, and the banner grows
 * out of that spot when the page arrives (a FLIP animation). Off in calm mode and with
 * reduced motion.
 */
const KEY = "dmtool:morph";
const FRESH_MS = 6000;

type Saved = { id: string; x: number; y: number; w: number; h: number; at: number };

/** Click handler for a list of cards: remembers the clicked card's art box. */
export function rememberMorph(e: MouseEvent) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const target = e.target as Element;
  if (!target.closest("a")) return;
  const art = target.closest("li")?.querySelector<HTMLElement>("[data-morph-art]");
  if (!art) return;
  // The marker is display:contents, so measure the picture inside it.
  const r = (art.firstElementChild ?? art).getBoundingClientRect();
  const saved: Saved = { id: art.dataset.morphArt!, x: r.left, y: r.top, w: r.width, h: r.height, at: Date.now() };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* private mode: no morph */
  }
}

function takeSaved(id: string): Saved | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    const s = JSON.parse(raw) as Saved;
    return s.id === id && Date.now() - s.at < FRESH_MS ? s : null;
  } catch {
    return null;
  }
}

/** Wraps the page banner: if the reader just clicked this entry's card, the banner grows out of it. */
export function MorphIn({ id, children }: { id: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    const from = takeSaved(id);
    if (!el || !from) return;
    if (document.documentElement.hasAttribute("data-calm") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = el.getBoundingClientRect();
    if (!to.width || !to.height) return;
    el.dataset.morphing = "";
    const anim = el.animate(
      [
        {
          transformOrigin: "top left",
          transform: `translate(${from.x - to.left}px, ${from.y - to.top}px) scale(${from.w / to.width}, ${from.h / to.height})`,
          borderRadius: "12px",
        },
        { transformOrigin: "top left", transform: "none" },
      ],
      { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" },
    );
    anim.onfinish = anim.oncancel = () => delete el.dataset.morphing;
    return () => anim.cancel();
  }, [id]);
  return (
    <div ref={box} className="relative data-[morphing]:z-[2]">
      {children}
    </div>
  );
}

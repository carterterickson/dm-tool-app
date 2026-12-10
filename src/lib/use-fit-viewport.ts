"use client";

import { useEffect, type RefObject } from "react";

/**
 * Keeps a sticky side column's bottom at the bottom of the window, so its own scroll reaches the
 * end without scrolling the page first (Carter's note #395). It is never taller than the main
 * column beside it, so it can't make the page scroll on its own (#450). Only while the column is
 * sticky (laptop width); on phone it flows with the page.
 */
export function useFitViewport(ref: RefObject<HTMLElement | null>, gap = 16) {
  useEffect(() => {
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        if (getComputedStyle(el).position !== "sticky") return void (el.style.maxHeight = "");
        const top = Math.max(el.getBoundingClientRect().top, gap);
        const main = el.previousElementSibling?.getBoundingClientRect().height ?? Infinity;
        el.style.maxHeight = `${Math.max(200, Math.min(window.innerHeight - top - gap, main))}px`;
      });
    };
    fit();
    const sib = ref.current?.previousElementSibling;
    const watch = typeof ResizeObserver !== "undefined" && sib ? new ResizeObserver(fit) : null;
    if (watch && sib) watch.observe(sib);
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(frame);
      watch?.disconnect();
      window.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
    };
  }, [ref, gap]);
}

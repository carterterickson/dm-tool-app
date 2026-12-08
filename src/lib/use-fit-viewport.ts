"use client";

import { useEffect, type RefObject } from "react";

/**
 * Keeps a sticky side column's bottom at the bottom of the window, so its own scroll reaches the
 * end without scrolling the page first (Carter's note #395). Only while the column is sticky
 * (laptop width); on phone it flows with the page.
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
        el.style.maxHeight = `${Math.max(200, window.innerHeight - top - gap)}px`;
      });
    };
    fit();
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
    };
  }, [ref, gap]);
}

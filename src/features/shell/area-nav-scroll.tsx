"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Phone area row: scrolls sideways, fades at the right edge so it reads as "more this way",
 * and brings the current area into view (so "Remember" isn't cut to "R").
 * On laptops it is the left rail: it stays put below the top bar while the page scrolls, and
 * scrolls on its own when it is taller than the window, so every area is always in reach (note #306).
 */
export function AreaNavScroll({ area, children }: { area?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const current = nav?.querySelector<HTMLElement>(':scope > [aria-current], :scope > div > [aria-current]');
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [area]);
  // The rail sits just below the sticky top bar; follow the bar's real height.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>("body header");
    if (!bar) return;
    const set = () => document.documentElement.style.setProperty("--shell-header-h", `${bar.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);
  return (
    <nav
      ref={ref}
      aria-label="Areas"
      className="rail hidden gap-1 overflow-x-auto sm:flex print:hidden border-b border-border bg-surface py-1.5 pr-8 pl-2 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none] sm:sticky sm:top-[var(--shell-header-h,53px)] sm:h-[calc(100dvh-var(--shell-header-h,53px))] sm:self-start sm:overflow-x-hidden sm:overflow-y-auto sm:overscroll-contain sm:[scrollbar-width:thin] sm:w-48 sm:shrink-0 [html[data-rail=icons]_&]:sm:w-14 [html[data-rail=icons]_&]:sm:px-1.5 sm:flex-col sm:gap-0.5 sm:border-r sm:border-b-0 sm:px-2 sm:py-3 sm:[mask-image:none]"
    >
      {children}
    </nav>
  );
}

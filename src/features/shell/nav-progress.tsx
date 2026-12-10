"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The page area's screen transition (Carter's pick, Dec 10: "soft dissolve").
 * Pages keep showing until the next one is ready (no blank flash). After a click on an
 * in-app link, if the next page isn't there within a moment, the current page softens and
 * dims, a light sweeps across it and a thin bar runs along the top. When the new page
 * arrives it clears into focus. Return visits open at once and only fade in briefly.
 * The top bar and side menu never move; only the page area animates.
 */
export function NavTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const stage = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  // A click on an in-app link to another page starts the transition.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setPending(url.pathname + url.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The page changed: stop waiting, and bring the new page in.
  const here = pathname + "?" + search;
  const [seen, setSeen] = useState({ here, pathname, waited: false });
  if (seen.here !== here) {
    setSeen({ here, pathname, waited: waiting });
    setPending(null);
    setWaiting(false);
  }
  useEffect(() => {
    const el = stage.current;
    if (!el || seen.pathname !== pathname) return;
    if (!el.dataset.ready) {
      el.dataset.ready = "1"; // first page of the visit: no entry animation
      return;
    }
    // Calm mode and reduced motion: the new page just appears (as MorphIn does).
    if (document.documentElement.hasAttribute("data-calm") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const phone = window.innerWidth < 768; // blur can blank tall layers on phone GPUs
    const frames = seen.waited && !phone
      ? [{ opacity: 0.55, filter: "blur(3px)" }, { opacity: 1, filter: "blur(0)" }]
      : [{ opacity: 0.4 }, { opacity: 1 }];
    el.animate(frames, { duration: seen.waited ? 280 : 160, easing: "ease-out" });
    // Only a new page animates in; a filter change on the same page doesn't.
  }, [seen, pathname]);

  useEffect(() => {
    if (!pending) return;
    // Pages that open at once never show the waiting state.
    const show = setTimeout(() => setWaiting(true), 120);
    // Never wait forever (a click the router ignored, or a page that failed).
    const stop = setTimeout(() => { setPending(null); setWaiting(false); }, 15000);
    return () => { clearTimeout(show); clearTimeout(stop); };
  }, [pending]);

  return (
    <>
      {waiting && (
        <div role="progressbar" aria-label="Opening page" className="nav-progress" data-testid="nav-progress">
          <span />
        </div>
      )}
      <div ref={stage} className="nav-stage flex min-w-0 flex-1 flex-col" data-waiting={waiting ? "" : undefined} aria-busy={waiting || undefined}>
        {children}
      </div>
    </>
  );
}

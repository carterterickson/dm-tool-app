"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * "← Back": the screen you were on a moment ago, like a browser's Back (Carter, Dec 3:
 * "the back arrow should literally take me to my previous screen"). The "↑ Lore" link
 * above a page is the other kind: one step up the path.
 * With no earlier screen in this tab (a shared link, a fresh tab), Back goes up instead.
 */

// Pages Back should never land on: going back to sign-in bounces you around.
const SKIP = /^\/(login|auth|signup)(\/|$)/;

type NavEntry = { url: string | null; index: number };
type NavApi = { currentEntry: NavEntry | null; entries(): NavEntry[] };
const navApi = () => (typeof window === "undefined" ? undefined : (window as unknown as { navigation?: NavApi }).navigation);

// Browsers without the Navigation API: track how far into this page load's history we are.
// A new screen pushes a history entry; a screen change with no push was Back or Forward.
let pos = -1;
let pushed = false;
let lastHref = "";
if (typeof window !== "undefined" && !navApi()) {
  const push = window.history.pushState.bind(window.history);
  window.history.pushState = (...args: Parameters<History["pushState"]>) => {
    pushed = true;
    push(...args);
  };
}
function noteScreen() {
  // Re-renders and remounts of the same screen don't move us.
  if (window.location.href === lastHref) return;
  const first = lastHref === "";
  lastHref = window.location.href;
  pos = first ? 0 : pushed ? pos + 1 : Math.max(0, pos - 1);
  pushed = false;
}

/** True when the tab's previous screen is a page of this app Back can return to. */
export function canGoBackInApp(): boolean {
  const nav = navApi();
  if (nav?.currentEntry) {
    const i = nav.currentEntry.index;
    if (i < 1) return false;
    // entries() lists only this site's entries, so the previous one is ours when it exists.
    const prev = nav.entries()[i - 1];
    if (!prev?.url) return false;
    return !SKIP.test(new URL(prev.url).pathname);
  }
  return pos > 0;
}

/** The parent page a framed page or page-drawn "↑" link points at. */
function upLinkHref(): string | null {
  return document.querySelector<HTMLAnchorElement>("a[data-up-link]")?.getAttribute("href") ?? null;
}

export function HistoryBack({ fallback, className = "" }: { fallback?: string | null; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [state, setState] = useState<{ back: boolean; up: string | null }>({ back: false, up: null });

  // Re-read on every screen change. History isn't known on the server, so this runs after paint.
  useEffect(() => {
    noteScreen();
    const read = () => setState({ back: canGoBackInApp(), up: fallback ?? upLinkHref() });
    read();
    // A page's own "↑" link can render a beat later (streamed content).
    const t = window.setTimeout(read, 300);
    return () => window.clearTimeout(t);
  }, [pathname, search, fallback]);

  if (!state.back && !state.up) return null;
  const go = () => {
    if (canGoBackInApp()) router.back();
    else if (state.up) router.push(state.up);
  };
  return (
    <button
      type="button"
      onClick={go}
      data-testid="history-back"
      aria-label="Back to previous screen"
      data-mode={state.back ? "history" : "up"}
      title={state.back ? "Back to the previous screen (Alt+←)" : "Back (no earlier screen in this tab, so this goes up a level)"}
      className={`inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text ${className}`}
    >
      <span aria-hidden="true" className="text-base leading-none">←</span>
      <span className="sr-only sm:not-sr-only">Back</span>
    </button>
  );
}

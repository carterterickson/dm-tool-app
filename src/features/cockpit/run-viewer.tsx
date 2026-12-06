"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";

/**
 * Pages opened from the Run cockpit (maps, handouts, a new scene, lore entries, Ctrl+K picks)
 * show inside Run instead of replacing it (nav audit #3, Carter Dec 2). Small pages get a wide
 * panel on the right; maps and other roomy pages get a large view over the cockpit.
 * Both have a clear close button and Esc. The page loads in a frame with the app shell left off.
 * The open page is in the address (?view=), so the browser's Back closes it and returns to Run,
 * and Back inside the viewer walks back through the pages opened in it (Carter, Dec 3).
 */
export type Viewing = { href: string; size: "panel" | "large" };

/** Fired by the command palette before it navigates; preventDefault() keeps the page in place. */
export const NAVIGATE_EVENT = "dmtool:navigate";

// Any maps or sites page (the world's, a battle map, a dungeon site) needs room.
const ROOMY = /\/(maps|map|sites|dungeon)(\/|$|\?)/;

export function viewFor(href: string): Viewing {
  return { href, size: ROOMY.test(href) ? "large" : "panel" };
}

/** The frame's URL: same page, with the shell left off. */
export function embedHref(href: string) {
  const [path, hash = ""] = href.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}embed=1${hash ? `#${hash}` : ""}`;
}

/** Links that should open inside Run: same-site pages, plain left click, not this page. */
function inRunTarget(e: MouseEvent, here: string): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as HTMLElement).closest("a");
  if (!a || a.target === "_blank" || a.hasAttribute("download") || a.dataset.leaveRun !== undefined) return null;
  const href = a.getAttribute("href");
  if (!href || !href.startsWith("/") || href.startsWith("//")) return null;
  if (href.split("?")[0].split("#")[0] === here) return null;
  return href;
}

/** Run's address with the viewer showing `href` (or closed, with null). */
function viewUrl(href: string | null) {
  const u = new URL(window.location.href);
  if (href) u.searchParams.set("view", href);
  else u.searchParams.delete("view");
  return u.pathname + u.search + u.hash;
}

/** How many viewer entries the current one sits past Run (0 on Run, or on a pasted ?view= link). */
function viewDepth(): number {
  const d = (window.history.state as { dmRunView?: unknown } | null)?.dmRunView;
  return typeof d === "number" && d > 0 ? d : 0;
}

export function useRunViewer(here: string) {
  // The ?view= value, read from the address (not useSearchParams, so preview pages still prerender).
  const [param, setParam] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setParam(new URL(window.location.href).searchParams.get("view"));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  // Only same-site paths: a ?view= from a pasted link can't frame another site.
  const viewing = useMemo(() => (param && param.startsWith("/") && !param.startsWith("//") ? viewFor(param) : null), [param]);
  // Opening is a new screen in the tab's history: Back returns to what was showing before.
  // Each viewer entry records how many steps it sits past Run, so Back and Forward keep it right.
  const open = useCallback((href: string) => {
    window.history.pushState({ dmRunView: viewDepth() + 1 }, "", viewUrl(href));
    setParam(href);
  }, []);

  // Ctrl+K picks ask first; Run keeps them in the viewer.
  useEffect(() => {
    const onNav = (e: Event) => {
      const href = (e as CustomEvent<{ href: string }>).detail?.href;
      if (!href || href.split("?")[0] === here) return;
      e.preventDefault();
      open(href);
    };
    window.addEventListener(NAVIGATE_EVENT, onNav);
    return () => window.removeEventListener(NAVIGATE_EVENT, onNav);
  }, [here, open]);

  const onClickCapture = useCallback(
    (e: MouseEvent) => {
      const href = inRunTarget(e, here);
      if (!href) return;
      e.preventDefault();
      open(href);
    },
    [here, open],
  );

  /** Back to Run. `steps` counts the pages walked inside the frame since it opened. */
  const close = useCallback((steps = 0) => {
    const depth = viewDepth();
    if (depth > 0) {
      // Step back over the frame's pages and the viewer entries since Run: Run, as it was.
      window.history.go(-(steps + depth));
    } else {
      // Opened from a link with ?view= in it: nothing of ours to step back over.
      window.history.replaceState(null, "", viewUrl(null));
      setParam(null);
    }
  }, []);
  return { viewing, open, close, onClickCapture };
}

export function RunViewer({ viewing, onClose }: { viewing: Viewing | null; onClose: (steps?: number) => void }) {
  const router = useRouter();
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [title, setTitle] = useState("");
  // The page now showing in the frame, when a link inside it moved on (e.g. a place to its map).
  const [framed, setFramed] = useState<{ from: string; at: string; depth: number } | null>(null);
  const frameWin = useRef<Window | null>(null);
  const depth = framed && framed.from === viewing?.href ? framed.depth : 0;

  // A ref too: the Esc listener inside the frame is set once per load and must see the latest.
  const depthRef = useRef(0);
  useEffect(() => {
    depthRef.current = depth;
  }, [depth]);

  const close = useCallback(() => {
    onClose(depthRef.current);
    // Something may have been created or changed in the frame (a new scene, a handout).
    router.refresh();
  }, [onClose, router]);

  // "← Back" walks back through the pages opened inside the viewer, then to Run.
  const back = useCallback(() => {
    if (depth > 0) frameWin.current?.history.back();
    else close();
  }, [depth, close]);

  // Focus moves to the close button once per opened page, not on every cockpit re-render.
  const openHref = viewing?.href;
  useEffect(() => {
    if (openHref) closeBtn.current?.focus();
  }, [openHref]);

  // Esc closes, whether focus is on Run or inside the framed page.
  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) close();
    },
    [close],
  );
  useEffect(() => {
    if (!openHref) return;
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      frameWin.current?.removeEventListener("keydown", onKey);
      frameWin.current = null;
    };
  }, [openHref, onKey]);

  if (!viewing) return null;
  const here = framed?.from === viewing.href ? framed.at : viewing.href;
  const large = viewFor(here).size === "large";
  return (
    <div className="fixed inset-0 top-[61px] z-40 flex justify-end" role="presentation">
      <button type="button" aria-hidden="true" tabIndex={-1} onClick={close} className="absolute inset-0 cursor-default bg-black/30" />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title || "Opened from Run"}
        className={`relative flex h-full flex-col overflow-hidden border-border bg-bg shadow-2xl sm:m-3 sm:h-[calc(100%-1.5rem)] sm:rounded-xl sm:border ${
          large ? "w-full" : "w-full lg:w-[min(52rem,62vw)]"
        }`}
      >
        <header className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
          <button ref={closeBtn} type="button" onClick={back} className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm font-medium hover:bg-surface-2">
            <span aria-hidden="true">←</span> {depth > 0 ? "Back" : "Back to Run"}
          </button>
          <span className="min-w-0 flex-1 truncate text-sm text-muted">{title}</span>
          <a href={viewing.href} target="_blank" rel="noreferrer" className="hidden min-h-9 items-center rounded-md px-2 text-sm text-muted hover:text-text sm:inline-flex">
            Open in a new tab
          </a>
          <button type="button" onClick={close} aria-label="Close" title="Close and go back to Run (Esc)" className="grid size-9 place-items-center rounded-md text-lg text-muted hover:bg-surface-2 hover:text-text">
            <span aria-hidden="true">×</span>
          </button>
        </header>
        <iframe
          key={viewing.href}
          src={embedHref(viewing.href)}
          title={title || "Opened from Run"}
          className="min-h-0 w-full flex-1 bg-bg"
          onLoad={(e) => {
            try {
              // Each load in the frame is a new document: move the Esc listener onto it.
              frameWin.current?.removeEventListener("keydown", onKey);
              frameWin.current = e.currentTarget.contentWindow;
              frameWin.current?.addEventListener("keydown", onKey);
              // Size the viewer for the page the frame is on now, including client navigations.
              const win = frameWin.current;
              if (win) {
                const from = viewing.href;
                // How far into the frame's own history it is: the Navigation API knows; otherwise count.
                const nav = (win as unknown as { navigation?: { currentEntry?: { index: number } | null } }).navigation;
                let count = 0;
                const track = (step = 0) => {
                  count = Math.max(0, count + step);
                  setFramed({ from, at: win.location.pathname + win.location.search, depth: nav?.currentEntry?.index ?? count });
                };
                track();
                win.history.pushState = ((orig) => (...args: Parameters<History["pushState"]>) => {
                  orig(...args);
                  track(1);
                })(win.history.pushState.bind(win.history));
                win.history.replaceState = ((orig) => (...args: Parameters<History["replaceState"]>) => {
                  orig(...args);
                  track();
                })(win.history.replaceState.bind(win.history));
                win.addEventListener("popstate", () => track(-1));
              }
              setTitle((e.currentTarget.contentDocument?.title ?? "").replace(/\s*[·|–-]\s*DM Tool$/, ""));
            } catch {
              setTitle("");
            }
          }}
        />
      </section>
    </div>
  );
}

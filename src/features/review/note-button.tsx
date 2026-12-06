"use client";

import { usePathname } from "next/navigation";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import { sendNote } from "./actions";
import { setPanelMode, usePanelMode } from "./panel-state";
import { ReviewPanel } from "./review-panel";

/** Shrink the picture so a note stays a few hundred KB. */
const MAX_WIDTH = 1280;

/** What Carter is looking at right now, as a JPEG data URL. Null if the browser can't. */
async function captureViewport(): Promise<string | null> {
  // The library waits for every <img> on the page to load, including lazy ones out of view
  // (the Review panel's screenshots) that never will, which hung capture for 30 s. Images not
  // loaded yet show blank on screen anyway, so park their src during the capture.
  const parked = [...document.images].filter((i) => !i.complete).map((i) => [i, i.getAttribute("src"), i.getAttribute("srcset")] as const);
  for (const [i] of parked) {
    i.removeAttribute("srcset");
    i.removeAttribute("src");
  }
  try {
    const { domToCanvas } = await import("modern-screenshot");
    const w = window.innerWidth;
    const h = window.innerHeight;
    const scale = Math.min(window.devicePixelRatio || 1, MAX_WIDTH / w, 2);
    const full = await domToCanvas(document.documentElement, {
      scale,
      backgroundColor: getComputedStyle(document.body).backgroundColor,
      // Skip the review layer itself and anything below the fold: on a long page (the Review
      // list) cloning and embedding every picture took 20 s on a phone.
      filter: (node) => {
        if (!(node instanceof Element)) return true;
        if (node instanceof HTMLElement && node.dataset.reviewSkip !== undefined) return false;
        const r = node.getBoundingClientRect();
        return !(r.height > 0 && r.top > h + 40 && getComputedStyle(node).position !== "fixed");
      },
      // Never leave Carter waiting on one slow font or picture.
      timeout: 5000,
    });
    const out = document.createElement("canvas");
    out.width = Math.round(w * scale);
    out.height = Math.round(h * scale);
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(full, 0, Math.round(window.scrollY * scale), out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL("image/jpeg", 0.72);
  } catch (e) {
    console.warn("screenshot failed", e);
    return null;
  } finally {
    for (const [i, src, srcset] of parked) {
      if (srcset !== null) i.setAttribute("srcset", srcset);
      if (src !== null) i.setAttribute("src", src);
    }
  }
}

function theme(): "light" | "dark" {
  const forced = document.documentElement.dataset.theme;
  if (forced === "light" || forced === "dark") return forced;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Carter's note box (review layer): a button on every page. It grabs a screenshot of
 * the page, takes a note, and files both as a GitHub issue labelled carter-note, where
 * Claude threads pick it up. Rendered only for REVIEW_ADMINS (see NoteGate).
 */
const noop = () => () => {};
/** True inside a frame, e.g. a page Run opens in its side panel: the outer page has the buttons. */
const useFramed = () => useSyncExternalStore(noop, () => window.self !== window.top, () => false);

export function NoteButton({ waiting }: { waiting: number }) {
  const pathname = usePathname();
  const framed = useFramed();
  const mode = usePanelMode();
  const [count, setCount] = useState(waiting);
  const panel = mode && pathname !== "/review" ? mode : null;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [withShot, setWithShot] = useState(true);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ number: number; url: string } | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);

  async function openBox() {
    setBusy(true);
    setError(null);
    setSent(null);
    setShot(await captureViewport());
    setBusy(false);
    setOpen(true);
    setTimeout(() => box.current?.focus(), 30);
  }

  function send() {
    if (!text.trim()) return setError("Write the note first.");
    start(async () => {
      const r = await sendNote({
        text,
        url: window.location.href,
        title: document.title,
        viewport: `${window.innerWidth}×${window.innerHeight} ${window.innerWidth < 640 ? "phone" : "laptop"}`,
        theme: theme(),
        shot: withShot ? shot : null,
      });
      if (!r.ok) return setError(r.error);
      setSent({ number: r.number, url: r.url });
      setText("");
      setOpen(false);
      setTimeout(() => setSent(null), 6000);
    });
  }

  if (framed) return null;
  return (
    <div data-review-skip className="print:hidden">
      {panel && <ReviewPanel mode={panel} waiting={count} onWaiting={setCount} onNote={openBox} />}
      {/* Phones: sit above the bottom tab bar, not on top of Lore/Remember/More. */}
      <div className={`fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-2 sm:right-4 sm:bottom-4 ${panel ? "max-sm:top-3 max-sm:bottom-auto sm:right-[calc(var(--review-panel-w,26rem)+1rem)]" : ""}`}>
        {sent && (
          <a
            href={sent.url}
            target="_blank"
            rel="noreferrer"
            role="status"
            className="rounded-md border border-border bg-text px-3 py-2 text-sm text-bg shadow-lg"
          >
            Sent as note #{sent.number}
          </a>
        )}
        {pathname !== "/review" && !panel && (
          <button
            type="button"
            onClick={() => setPanelMode("open")}
            className="grid min-h-11 place-items-center rounded-full border border-border bg-surface px-3 text-sm font-semibold text-text shadow-md hover:bg-surface-2 sm:min-h-9"
            aria-label={`Review list, ${count} waiting`}
          >
            <span>
              Review{count > 0 && <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 font-mono text-xs text-accent-text">{count}</span>}
            </span>
          </button>
        )}
        <button
          type="button"
          hidden={Boolean(panel)}
          onClick={openBox}
          disabled={busy}
          className="min-h-11 rounded-full border border-accent bg-accent px-4 text-sm font-semibold text-accent-text shadow-md hover:opacity-90 disabled:opacity-60 sm:min-h-9"
        >
          {busy ? "Capturing…" : "✎ Note"}
        </button>
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Note to Claude"
        side="right"
        footer={
          <>
            <button type="button" className={buttonQuiet} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className={button} onClick={send} disabled={pending}>
              {pending ? "Sending…" : "Send note"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="font-mono text-xs break-all text-muted">{pathname}</p>
          <label className="flex flex-col gap-1 text-sm font-medium">
            What should change?
            <textarea
              ref={box}
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
              }}
              placeholder="The Add button is hidden on phone. Move it under the title."
              className={textarea}
            />
          </label>
          {shot ? (
            <label className="flex flex-col gap-2 text-sm">
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={withShot} onChange={(e) => setWithShot(e.target.checked)} className="size-4 accent-[var(--accent)]" />
                Attach this screenshot
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from this page */}
              <img src={shot} alt="Screenshot of this page" className={`max-h-80 w-full rounded-md border border-border object-cover object-top ${withShot ? "" : "opacity-40"}`} />
            </label>
          ) : (
            <p className="text-sm text-muted">No screenshot: this page couldn&apos;t be captured. The note still records the page.</p>
          )}
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
          <p className="text-xs text-muted">Files a GitHub issue that Claude picks up. ⌘/Ctrl + Enter sends.</p>
        </div>
      </Dialog>
    </div>
  );
}

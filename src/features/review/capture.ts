"use client";

/** Shrink the picture so a note stays a few hundred KB. */
const MAX_WIDTH = 1280;

/** What Carter is looking at right now, as a JPEG data URL. Null if the browser can't. */
export async function captureViewport(): Promise<string | null> {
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
      // Render the whole page height, so a scrolled-down view (a long Review list) isn't cut off
      // at the first screen and shown as black.
      width: document.documentElement.clientWidth,
      height: Math.max(document.documentElement.scrollHeight, window.scrollY + h),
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

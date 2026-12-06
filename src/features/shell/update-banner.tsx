"use client";

import { useEffect, useState } from "react";

const MINE = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

/**
 * Offers a reload when a newer version of the app is live. A tab opened before a deploy keeps
 * running the old screens until it reloads (Carter's reviews #221 and #225 tested an old tab).
 */
export function UpdateBanner() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (MINE === "dev") return;
    const check = async () => {
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        const { build } = (await res.json()) as { build?: string };
        if (build && build !== "dev" && build !== MINE) setStale(true);
      } catch {
        // Offline or a blip: try again next time.
      }
    };
    const onShow = () => document.visibilityState === "visible" && check();
    check();
    const t = setInterval(check, 5 * 60_000);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, []);
  if (!stale) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-20 z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-lg border border-accent bg-surface px-4 py-2 text-sm shadow-lg sm:bottom-4">
      <span>A new version of the app is live.</span>
      <button type="button" onClick={() => window.location.reload()} className="rounded-md bg-accent px-3 py-1.5 font-semibold text-accent-text">
        Reload
      </button>
    </div>
  );
}

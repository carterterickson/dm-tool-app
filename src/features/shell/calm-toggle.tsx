"use client";

import { useEffect, useState } from "react";
import { CALM_KEY } from "./restore-scripts";

/**
 * Calm mode: stops the app's decorative motion (title ink, list entrances, sparkles, hover fades).
 * The system's reduced-motion setting already does this; the button is for everyone else.
 */
export function CalmToggle({ className = "" }: { className?: string; withLabel?: boolean }) {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    // Hydration can drop the pre-paint attribute from <html>, so re-apply it from storage here.
    let on = document.documentElement.dataset.calm === "1";
    try {
      on = localStorage.getItem(CALM_KEY) === "1";
    } catch {
      /* keep the pre-paint value */
    }
    if (on) document.documentElement.dataset.calm = "1";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
    setCalm(on);
  }, []);
  const toggle = () => {
    const next = !calm;
    setCalm(next);
    if (next) document.documentElement.dataset.calm = "1";
    else delete document.documentElement.dataset.calm;
    try {
      localStorage.setItem(CALM_KEY, next ? "1" : "0");
    } catch {
      /* convenience only */
    }
  };
  return (
    <button
      type="button"
      aria-pressed={calm}
      onClick={toggle}
      title={calm ? "Calm mode is on: fewer colors and no motion" : "Calm mode: fewer colors and no motion, for reading at the table"}
      className={`flex min-h-9 items-center gap-2 rounded-md px-2 text-sm ${calm ? "bg-accent-soft font-semibold text-text" : "text-muted hover:bg-surface-2 hover:text-text"} ${className}`}
    >
      {/* A small on/off switch next to the words, so it reads as a setting (note #245). */}
      <span aria-hidden="true" className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${calm ? "bg-accent" : "bg-border"}`}>
        <span className={`absolute size-3 rounded-full bg-surface shadow-sm transition-[left] ${calm ? "left-3.5" : "left-0.5"}`} />
      </span>
      <span>Calm mode</span>
    </button>
  );
}

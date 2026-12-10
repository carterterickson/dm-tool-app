"use client";

import { useEffect, useState } from "react";
import { RAIL_EVENT, RAIL_KEY } from "./restore-scripts";

/** Collapses the laptop's left rail to its icons and back (note #248). */
export function RailToggle({ className = "mt-4 border-t border-border pt-3" }: { className?: string }) {
  const [icons, setIcons] = useState(false);
  useEffect(() => {
    let on = document.documentElement.dataset.rail === "icons";
    try {
      on = localStorage.getItem(RAIL_KEY) === "icons";
    } catch {
      /* keep the pre-paint value */
    }
    if (on) document.documentElement.dataset.rail = "icons";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
    setIcons(on);
    // A page can fold the rail for room (the character sheet): follow it.
    const sync = () => setIcons(document.documentElement.dataset.rail === "icons");
    window.addEventListener(RAIL_EVENT, sync);
    return () => window.removeEventListener(RAIL_EVENT, sync);
  }, []);
  const toggle = () => {
    const next = document.documentElement.dataset.rail !== "icons";
    setIcons(next);
    if (next) document.documentElement.dataset.rail = "icons";
    else delete document.documentElement.dataset.rail;
    try {
      localStorage.setItem(RAIL_KEY, next ? "icons" : "full");
    } catch {
      /* convenience only */
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={icons}
      aria-label={icons ? "Show menu labels" : "Collapse menu to icons"}
      title={icons ? "Show menu labels" : "Collapse menu to icons"}
      className={`hidden min-h-9 items-center gap-2.5 rounded-md px-3 text-sm text-muted hover:text-text sm:flex ${className}`}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {icons ? <path d="M6 3.5 10.5 8 6 12.5" /> : <path d="M10 3.5 5.5 8l4.5 4.5" />}
      </svg>
      <span className="[html[data-rail=icons]_&]:sr-only">Collapse</span>
    </button>
  );
}

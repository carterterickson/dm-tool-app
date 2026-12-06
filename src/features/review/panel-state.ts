"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the floating Review panel is open, kept in sessionStorage so it stays open
 * across pages and reloads in this tab. "peek" shows only the panel's header on phone.
 */
export type PanelMode = "open" | "full" | "peek";

const KEY = "review-panel";
const EVENT = "review-panel";
/** Fallback when the browser blocks sessionStorage. */
let memory: PanelMode | null = null;

function read(): PanelMode | null {
  try {
    const v = sessionStorage.getItem(KEY);
    return v === "open" || v === "full" || v === "peek" ? v : null;
  } catch {
    return memory;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function setPanelMode(mode: PanelMode | null) {
  memory = mode;
  try {
    if (mode) sessionStorage.setItem(KEY, mode);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode: the panel still works until the next reload */
  }
  window.dispatchEvent(new Event(EVENT));
}

export const usePanelMode = () => useSyncExternalStore(subscribe, read, () => null);

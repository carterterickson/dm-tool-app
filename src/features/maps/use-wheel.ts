"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Wheel zoom that keeps the page still. React's onWheel listener is passive, so it can't stop the
 * page from scrolling at the same time; this one is registered with passive: false.
 */
export function useWheelZoom(target: RefObject<Element | null>, onWheel: (e: WheelEvent) => void) {
  const latest = useRef(onWheel);
  const bound = useRef<{ el: Element; fn: (e: Event) => void } | null>(null);
  // Runs after every render: keeps the handler fresh and follows the element if it mounts later.
  useEffect(() => {
    latest.current = onWheel;
    const el = target.current;
    if (bound.current?.el === el) return;
    if (bound.current) bound.current.el.removeEventListener("wheel", bound.current.fn);
    bound.current = null;
    if (!el) return;
    const fn = (e: Event) => {
      e.preventDefault();
      latest.current(e as WheelEvent);
    };
    el.addEventListener("wheel", fn, { passive: false });
    bound.current = { el, fn };
  });
  useEffect(
    () => () => {
      if (bound.current) bound.current.el.removeEventListener("wheel", bound.current.fn);
      bound.current = null;
    },
    [],
  );
}

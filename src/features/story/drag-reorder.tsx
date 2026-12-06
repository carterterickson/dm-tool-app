"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { reorderBeats } from "./actions";
import { reorder } from "./living";

/**
 * Drag-to-reorder for a lane of beats (T-03.01.03). Children are <li data-drag-id> items.
 * Mouse and pen drag on laptops; the arrow buttons stay for touch and keyboard.
 */
export function DragReorder({ ids, label, className, preview, children }: { ids: string[]; label: string; className: string; preview?: boolean; children: ReactNode }) {
  const dragged = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [, start] = useTransition();
  const idOf = (t: EventTarget | null) => (t instanceof Element ? (t.closest("[data-drag-id]") as HTMLElement | null)?.dataset.dragId ?? null : null);
  return (
    <ol
      aria-label={label}
      className={className}
      data-drop-over={over ?? undefined}
      onDragStart={(e) => {
        dragged.current = idOf(e.target);
        if (dragged.current) e.dataTransfer.setData("text/plain", dragged.current);
      }}
      onDragOver={(e) => {
        if (!dragged.current) return;
        e.preventDefault();
        setOver(idOf(e.target));
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        const moved = dragged.current;
        const before = idOf(e.target);
        dragged.current = null;
        setOver(null);
        if (!moved || moved === before) return;
        const order = reorder(ids, moved, before);
        if (!preview) start(() => reorderBeats(order));
      }}
      onDragEnd={() => {
        dragged.current = null;
        setOver(null);
      }}
    >
      {children}
    </ol>
  );
}

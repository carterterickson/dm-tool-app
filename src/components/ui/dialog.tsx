"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useCloseWhenHidden } from "@/lib/close-when-hidden";

/**
 * Modal dialog and sheet (T-00.07.01), built on the native <dialog> element: focus trap,
 * Escape to close and the backdrop come from the browser. `side="bottom"` is a phone-style
 * bottom sheet; `side="right"` slides in from the right on wide screens and is a bottom
 * sheet on phones.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  side,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  side?: "bottom" | "right";
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  useCloseWhenHidden(ref);
  const shape =
    side === "right"
      ? "ui-sheet ui-sheet-right"
      : side === "bottom"
        ? "ui-sheet ui-sheet-bottom"
        : "ui-dialog";
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the <dialog> itself.
        if (e.target === e.currentTarget) onClose();
      }}
      className={`${shape} border ${side ? "border-border shadow-xl" : ""} bg-surface p-0 text-text backdrop:bg-black/40`}
    >
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="min-h-9 min-w-9 rounded-md text-muted hover:bg-surface-2">
            ✕
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto p-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">{footer}</footer>}
      </div>
    </dialog>
  );
}

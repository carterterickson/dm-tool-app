"use client";

import { createContext, useEffect, useState } from "react";

/** Display modes for the table (T-05.01.06): dim for a dark room, high contrast for glare, large text. */
export type TableMode = { look: "normal" | "dim" | "contrast"; large: boolean };

const KEY = "dmtool:table-mode";
const LOOKS: { key: TableMode["look"]; label: string }[] = [
  { key: "normal", label: "Normal" },
  { key: "dim", label: "Dim" },
  { key: "contrast", label: "High contrast" },
];

export function tableModeClass(m: TableMode) {
  return [m.look === "dim" ? "table-dim" : m.look === "contrast" ? "table-contrast" : "", m.large ? "table-large" : ""].filter(Boolean).join(" ");
}

/** The table-mode classes, for panels portaled out of the cockpit (Run guide popovers, Codex on #527). */
export const TableModeClass = createContext("");

/** Remembered on this device. */
export function useTableMode(): [TableMode, (m: TableMode) => void] {
  const [mode, setMode] = useState<TableMode>({ look: "normal", large: false });
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
      if (raw && LOOKS.some((l) => l.key === raw.look)) setMode({ look: raw.look, large: !!raw.large });
    } catch {
      /* default look */
    }
  }, []);
  const save = (m: TableMode) => {
    setMode(m);
    try {
      localStorage.setItem(KEY, JSON.stringify(m));
    } catch {
      /* convenience only */
    }
  };
  return [mode, save];
}

/** The display picker folded behind a gear (Carter: "hide it behind a gear button"). */
export function TableModeMenu({ mode, onChange, className = "" }: { mode: TableMode; onChange: (m: TableMode) => void; className?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary aria-label="Display settings" title="Display settings" className="grid size-9 cursor-pointer list-none place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-text [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      </summary>
      <div className="absolute top-full right-0 z-20 mt-1 w-64 rounded-lg border border-border bg-surface p-2 shadow-lg">
        <p className="px-1 pb-1 text-xs font-semibold text-muted">Table display</p>
        <TableModePicker mode={mode} onChange={onChange} />
      </div>
    </details>
  );
}

export function TableModePicker({ mode, onChange }: { mode: TableMode; onChange: (m: TableMode) => void }) {
  return (
    <div role="group" aria-label="Table display" className="flex flex-wrap items-center gap-1 text-xs">
      {LOOKS.map((l) => (
        <button
          key={l.key}
          type="button"
          aria-pressed={mode.look === l.key}
          onClick={() => onChange({ ...mode, look: l.key })}
          className={`min-h-9 rounded-md px-2 ${mode.look === l.key ? "bg-accent-soft font-semibold text-text" : "text-muted hover:bg-surface-2"}`}
        >
          {l.label}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={mode.large}
        onClick={() => onChange({ ...mode, large: !mode.large })}
        className={`min-h-9 rounded-md px-2 ${mode.large ? "bg-accent-soft font-semibold text-text" : "text-muted hover:bg-surface-2"}`}
      >
        Large text
      </button>
    </div>
  );
}

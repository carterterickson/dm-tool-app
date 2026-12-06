"use client";

import { useEffect, useId, useRef, useState } from "react";

export type ChoiceOption = { value: string; label: string; group?: string; /** A second, muted line under the label. */ hint?: string };

/**
 * A dropdown for quick picks with more than three options: shows the choice in one line, opens
 * a list with a search box and group headings, so a long list of NPCs or places never turns
 * into a sideways row of chips. `allowCustom` lets the DM type a value that isn't listed.
 */
export function ChoiceSelect({
  label,
  value,
  options,
  multi = false,
  allowCustom = false,
  placeholder = "Choose…",
  onChange,
}: {
  label: string;
  value: string;
  options: ChoiceOption[];
  multi?: boolean;
  allowCustom?: boolean;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const chosen = multi ? value.split(", ").filter(Boolean) : value ? [value] : [];
  const searchable = allowCustom || options.length > 7;

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const f = q.trim().toLowerCase();
  const shown = f ? options.filter((o) => o.label.toLowerCase().includes(f) || (o.group ?? "").toLowerCase().includes(f)) : options;
  const custom = allowCustom && f && !options.some((o) => o.label.toLowerCase() === f) ? q.trim() : "";
  const rows: ChoiceOption[] = [...shown, ...(custom ? [{ value: custom, label: `Use “${custom}”` }] : [])];
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;

  const choose = (v: string) => {
    if (multi) {
      const next = chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v];
      onChange(next.join(", "));
    } else {
      onChange(value === v ? "" : v);
      setOpen(false);
      setQ("");
      button.current?.focus();
    }
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && rows[active]) {
      e.preventDefault();
      choose(rows[active].value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    }
  };

  const heads = rows.map((o, i) => (o.group && o.group !== rows[i - 1]?.group ? o.group : null));
  return (
    <div ref={box} className="relative" onKeyDown={open ? key : undefined}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${chosen.length ? chosen.map(labelOf).join(", ") : "none"}`}
        onClick={() => {
          setOpen((o) => !o);
          setActive(0);
        }}
        className={`flex min-h-11 w-full items-center gap-2 rounded-md border bg-surface px-3 text-left text-base sm:min-h-10 sm:text-sm ${open ? "border-accent" : "border-border"} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
      >
        <span className={`min-w-0 flex-1 truncate ${chosen.length ? "font-medium" : "text-muted"}`}>{chosen.length ? chosen.map(labelOf).join(", ") : placeholder}</span>
        <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className={`shrink-0 text-muted transition ${open ? "rotate-180" : ""}`}>
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-md border border-border bg-surface shadow-xl">
          {searchable && (
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              placeholder={allowCustom ? "Search or type your own" : `Search ${options.length}`}
              aria-label={`Search ${label}`}
              aria-controls={listId}
              className="min-h-10 w-full border-b border-border bg-transparent px-3 text-sm outline-none focus-visible:shadow-[inset_0_-2px_0_var(--accent)]"
            />
          )}
          <ul id={listId} role="listbox" aria-label={label} aria-multiselectable={multi || undefined} className="max-h-64 overflow-y-auto p-1">
            {rows.length === 0 && <li className="px-3 py-2 text-sm text-muted">Nothing matches.</li>}
            {rows.map((o, i) => {
              const head = heads[i];
              const on = chosen.includes(o.value);
              return (
                <li key={`${o.group ?? ""}-${o.value}`} role="presentation">
                  {head && <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{head}</p>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={on}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(o.value)}
                    className={`flex min-h-10 w-full items-center gap-2 rounded px-2 text-left text-sm sm:min-h-8 ${i === active ? "bg-surface-2" : ""}`}
                  >
                    <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-sm border text-[10px] ${on ? "border-accent bg-accent text-accent-text" : "border-border"} ${multi ? "" : "rounded-full"}`}>
                      {on ? "✓" : ""}
                    </span>
                    <span className="flex min-w-0 flex-col py-1">
                      <span className="truncate">{o.label}</span>
                      {o.hint && <span className="truncate text-xs text-muted">{o.hint}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

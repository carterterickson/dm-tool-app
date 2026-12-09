"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { input } from "@/components/ui/styles";

type Hit = { id: string; name: string; kind: string; summary: string };

/** Bold the part of the name that matches what was typed. */
function Mark({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.trim().toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  const n = q.trim().length;
  return (
    <>
      {text.slice(0, i)}
      <strong className="font-semibold text-text">{text.slice(i, i + n)}</strong>
      {text.slice(i + n)}
    </>
  );
}

/**
 * The rules search box, with suggestions underneath as you type (Carter's note #480). Arrow keys
 * move through them, Enter opens one; Enter with none picked still shows the full results page.
 */
export function RuleSearch({
  base,
  entryBase,
  defaultValue,
  kind,
}: {
  /** The rules page: the form posts here and suggestions load from `${base}/suggest`. */
  base: string;
  /** Prefix for one entry's page: `${entryBase}/${id}`. */
  entryBase: string;
  defaultValue: string;
  kind: string | null;
}) {
  const router = useRouter();
  const id = useId();
  const listId = `${id}-list`;
  const [q, setQ] = useState(defaultValue);
  const [hits, setHits] = useState<Hit[]>([]);
  const [forQ, setForQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);

  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const params = new URLSearchParams({ q: term });
      if (kind) params.set("kind", kind);
      try {
        const res = await fetch(`${base}/suggest?${params}`, { signal: ctl.signal });
        if (!res.ok) return;
        const body = (await res.json()) as { hits: Hit[] };
        setHits(body.hits);
        setForQ(term);
        setActive(-1);
      } catch {
        // Aborted by the next keystroke, or offline: keep what's showing.
      }
    }, 120);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [term, kind, base]);

  const ready = term.length >= 2 && forQ.length >= 2;
  const shown = ready ? hits : [];
  const allHref = `${base}?q=${encodeURIComponent(term)}${kind ? `&kind=${kind}` : ""}`;
  // The last row always offers the full results page.
  const rows = ready
    ? [
        ...shown.map((h) => ({ key: h.id, href: `${entryBase}/${h.id}`, hit: h })),
        { key: "all", href: allHref, hit: null },
      ]
    : [];
  const expanded = open && rows.length > 0;

  const go = (href: string) => {
    setOpen(false);
    setActive(-1);
    router.push(href);
  };

  return (
    <div
      ref={box}
      className="relative"
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Search the rules
      </label>
      <input
        id={id}
        name="q"
        type="search"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && rows.length) {
            e.preventDefault();
            setOpen(true);
            setActive((a) => (a + 1) % rows.length);
          } else if (e.key === "ArrowUp" && rows.length) {
            e.preventDefault();
            setOpen(true);
            setActive((a) => (a <= 0 ? rows.length - 1 : a - 1));
          } else if (e.key === "Escape") {
            setOpen(false);
          } else if (e.key === "Enter" && expanded && active >= 0) {
            e.preventDefault();
            go(rows[active].href);
          }
        }}
        placeholder="Search rules, spells, items, conditions…"
        className={input}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Suggestions"
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-20 mt-1 max-h-[min(24rem,60vh)] overflow-y-auto rounded-lg border border-border bg-surface py-1 shadow-[var(--shadow-card)]"
      >
        {rows.map((r, i) => (
          <li
            key={r.key}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActive(i)}
            onClick={() => go(r.href)}
            className={`flex cursor-pointer flex-col px-3 py-2 ${i === active ? "bg-surface-2" : ""} ${r.hit ? "" : "border-t border-border text-sm font-medium text-accent"}`}
          >
            {r.hit ? (
              <>
                <span className="text-text">
                  <Mark text={r.hit.name} q={term} />
                </span>
                <span className="truncate text-xs text-muted">
                  {r.hit.kind}
                  {r.hit.summary && ` · ${r.hit.summary}`}
                </span>
              </>
            ) : shown.length ? (
              `See all results for “${term}”`
            ) : (
              `No quick matches. Search everything for “${term}”`
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

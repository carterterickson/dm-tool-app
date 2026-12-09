"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { searchLibrary, type LibraryHit } from "@/features/library/actions";
import { createStub } from "./actions";
import { typeDef } from "./registry";
import { toneStyle } from "./type-tone";
import { applyEdit, fromStored, insertMention, insertPlain, toStored, type Draft } from "./mention-model";
import { matchEntities, type SearchEntry } from "./search";

/**
 * Markdown textarea with @-mentions (T-01.03.02, T-01.03.03).
 * Typing "@" and two letters lists matching entities; Enter or tap inserts the name.
 * The box shows only the name; it is saved as `@[Name](id)` (via a hidden input), so
 * renames show everywhere. Unknown names offer "Create".
 * Library creatures, spells and items are listed too (T-12.10): tap to link one as
 * `@[Name](lib:id)`, or "Embed" to show its stat block or card in the page.
 */
export function MentionTextarea({
  name,
  defaultValue = "",
  index,
  worldId,
  label,
  rows = 8,
  placeholder,
  className = "",
  onChange,
  value,
  autoFocus,
  id,
  readOnly,
}: {
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (v: string) => void;
  index: SearchEntry[];
  worldId: string;
  label: string;
  rows?: number;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  /** Set when a visible <label htmlFor> elsewhere names the box; the hidden label is then left out. */
  id?: string;
  readOnly?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Draft>(() => fromStored(value ?? defaultValue));
  // A parent that sets `value` (say, clearing after save) resets what is shown.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== undefined && value !== toStored(draft)) setDraft(fromStored(value));
  }
  const text = draft.text;
  const stored = toStored(draft);
  const [query, setQuery] = useState<{ start: number; q: string } | null>(null);
  const [active, setActive] = useState(0);
  const [extra, setExtra] = useState<SearchEntry[]>([]);
  const [pending, start] = useTransition();
  const all = useMemo(() => [...extra, ...index], [extra, index]);
  const results = useMemo(
    () => (query && query.q.length >= 1 ? matchEntities(all, query.q, 6) : []),
    [all, query],
  );
  const [lib, setLib] = useState<LibraryHit[]>([]);
  const q = query?.q.trim() ?? "";
  useEffect(() => {
    if (q.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      searchLibrary(q)
        .then((hits) => live && setLib(hits))
        .catch(() => live && setLib([]));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  const libShown = q.length >= 2 ? lib : [];

  const commit = (d: Draft, caret?: number) => {
    const plain = { text: d.text, marks: d.marks };
    setDraft(plain);
    onChange?.(toStored(plain));
    if (caret !== undefined)
      requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(caret, caret);
      });
  };

  function detect(el: HTMLTextAreaElement) {
    const upto = el.value.slice(0, el.selectionStart);
    const m = upto.match(
      /(^|[\s(])@([^\s@\[\]()]{0,40}(?: [^\s@\[\]()]{1,40}){0,3})$/,
    );
    if (m) {
      setQuery({ start: upto.length - m[2].length - 1, q: m[2] });
      setActive(0);
    } else setQuery(null);
  }

  function insert(entry: { id: string; name: string }) {
    const el = ref.current;
    if (!el || !query) return;
    const d = insertMention(draft, query.start, el.selectionStart, entry.name, entry.id);
    setQuery(null);
    commit(d, d.caret);
  }

  function create(type: string) {
    if (!query) return;
    const nm = query.q.trim();
    start(async () => {
      const made = await createStub({ worldId, name: nm, type });
      const entry: SearchEntry = {
        id: made.id,
        name: made.name,
        type: made.type,
        aliases: [],
        tags: [],
        summary: "",
        status: "",
        campaign_id: null,
      };
      setExtra((e) => [entry, ...e]);
      insert(entry);
    });
  }

  const linkLib = (h: LibraryHit) => insert({ name: h.name, id: `lib:${h.id}` });
  // An embed sits on a line of its own.
  const embedLib = (h: LibraryHit) => {
    const kind =
      h.kind === "creature" ? "stat" : h.kind === "spell" ? "spell" : "item";
    const el = ref.current;
    if (!el || !query) return;
    const before = text.slice(0, query.start);
    const d = insertPlain(
      draft,
      query.start,
      el.selectionStart,
      `${before && !before.endsWith("\n") ? "\n" : ""}[[${kind}:${h.name}]]\n`,
    );
    setQuery(null);
    commit(d, d.caret);
  };

  const showMenu = query !== null && query.q.length >= 1;
  const options = results.length + libShown.length + (query?.q.trim() ? 2 : 0);

  return (
    <div className="relative">
      {!id && (
        <label className="sr-only" htmlFor={`mt-${name ?? label}`}>
          {label}
        </label>
      )}
      <div
        ref={backdrop}
        aria-hidden
        data-mirror=""
        className={`pointer-events-none absolute inset-0 overflow-hidden rounded-md border border-transparent bg-surface px-3 py-2 font-sans text-base leading-relaxed break-words whitespace-pre-wrap text-text [scrollbar-gutter:stable] ${className}`}
      >
        {draftParts(draft)}
        {"\n"}
      </div>
      {name && <input type="hidden" name={name} value={stored} />}
      <textarea
        id={id ?? `mt-${name ?? label}`}
        ref={ref}
        readOnly={readOnly}
        aria-busy={readOnly || undefined}
        onScroll={(e) => {
          if (backdrop.current) backdrop.current.scrollTop = e.currentTarget.scrollTop;
        }}
        value={text}
        rows={rows}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => {
          const el = e.target;
          const d = applyEdit(draft, el.value, el.selectionStart);
          commit(d, d.caret);
          if (d.caret === undefined) detect(el);
          else setQuery(null);
        }}
        onClick={(e) => detect(e.currentTarget)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        onKeyDown={(e) => {
          if (!showMenu || options === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % options);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a - 1 + options) % options);
          } else if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            if (active < results.length) insert(results[active]);
            else if (active < results.length + libShown.length)
              linkLib(libShown[active - results.length]);
            else
              create(
                active === results.length + libShown.length
                  ? "npc"
                  : "location",
              );
          } else if (e.key === "Escape") setQuery(null);
        }}
        className={`relative block w-full rounded-md border border-border bg-transparent px-3 py-2 font-sans text-base leading-relaxed text-transparent caret-text [scrollbar-gutter:stable] selection:bg-accent-soft selection:text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent ${className}`}
      />
      {showMenu && (
        <ul
          role="listbox"
          aria-label="Link to"
          className="absolute right-0 left-0 z-20 mt-1 max-h-72 overflow-auto rounded-md border border-border bg-surface p-1 shadow-lg"
        >
          {results.map((r, i) => (
            <li key={r.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(r)}
                className={`flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm ${i === active ? "bg-accent-soft" : ""}`}
              >
                <TypeBadge type={r.type} />
                <span className="font-medium">{r.name}</span>
                {r.summary && (
                  <span className="truncate text-muted">{r.summary}</span>
                )}
              </button>
            </li>
          ))}
          {libShown.map((h, j) => {
            const i = results.length + j;
            return (
              <li
                key={h.id}
                role="option"
                aria-selected={i === active}
                className="flex items-center gap-1"
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => linkLib(h)}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-2 text-left text-sm ${i === active ? "bg-accent-soft" : ""}`}
                >
                  <LibBadge kind={h.kind} />
                  <span className="font-medium">{h.name}</span>
                  <span className="truncate text-muted">{h.summary}</span>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => embedLib(h)}
                  aria-label={`Embed ${h.name}`}
                  className="shrink-0 rounded border border-border px-2 py-1.5 text-xs text-muted hover:text-text"
                >
                  Embed
                </button>
              </li>
            );
          })}
          {query?.q.trim() &&
            (["npc", "location"] as const).map((t, j) => (
              <li
                key={t}
                role="option"
                aria-selected={active === results.length + libShown.length + j}
              >
                <button
                  type="button"
                  disabled={pending}
                  onMouseDown={(e) => e.preventDefault()}
                  data-type={t}
                  onClick={(e) => create(e.currentTarget.dataset.type ?? "npc")}
                  className={`w-full rounded px-2 py-2 text-left text-sm text-muted ${active === results.length + libShown.length + j ? "bg-accent-soft" : ""}`}
                >
                  Create {typeDef(t).label} “{query.q.trim()}”
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

export function TypeBadge({ type }: { type: string }) {
  const def = typeDef(type);
  return (
    <span
      title={def.label}
      style={toneStyle(type)}
      className="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded px-1 font-mono text-[11px] font-semibold"
    >
      {def.badge}
    </span>
  );
}

const LIB_BADGE = {
  creature: ["⚔", "Library creature"],
  spell: ["✦", "Library spell"],
  magic_item: ["◆", "Library magic item"],
} as const;

/** Marks a menu row as a Library entry, not a lore page. */
function LibBadge({ kind }: { kind: LibraryHit["kind"] }) {
  const [icon, label] = LIB_BADGE[kind];
  return (
    <span
      title={label}
      className="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded border border-accent/40 bg-accent-soft px-1 text-[11px]"
    >
      {icon}
    </span>
  );
}

/** Draws the shown text with each linked name as a soft chip, letter for letter. */
function draftParts({ text, marks }: Draft) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const r of marks) {
    if (r.start > last) out.push(text.slice(last, r.start));
    out.push(
      <span key={r.start} className="rounded-sm bg-accent-soft text-accent">
        {text.slice(r.start, r.end)}
      </span>,
    );
    last = r.end;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

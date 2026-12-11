"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadIndex } from "@/features/lore/index-action";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { matchEntities, type SearchEntry } from "@/features/lore/search";
import { AddPicker, orderedKinds, readQuery, rememberPick, type AddExtra } from "@/features/create/add-picker";
import { addHref, type AddKind } from "@/features/create/catalog";
import { matchPages, pageIndex } from "./pages";
import { useCloseWhenHidden } from "@/lib/close-when-hidden";

type Action = { id: string; label: string; href?: string };

/** True while the user is typing in a field, so single-key shortcuts stay out of the way. */
function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/**
 * Ctrl+K / ⌘K command palette (T-01.07.03): find any entity by name, alias, tag or summary,
 * jump to it or create something new. The world index loads each time it opens.
 */
export function CommandPalette({
  worldId,
  campaignId,
  preload,
}: {
  worldId: string;
  campaignId?: string;
  preload?: SearchEntry[];
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  useCloseWhenHidden(dialog);
  const input = useRef<HTMLInputElement>(null);
  const [index, setIndex] = useState<SearchEntry[] | null>(preload ?? null);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  // Arrow keys used since the last keystroke in the box: only then does a no-match list get a highlight.
  const [moved, setMoved] = useState(false);
  const [mode, setMode] = useState<"all" | "new">("all");
  // The Add menu's open group (choice 9 A).
  const [group, setGroup] = useState<string | null>(null);

  function open(m: "all" | "new" = "all") {
    setMode(m);
    dialog.current?.showModal();
    setQ("");
    setActive(0);
    requestAnimationFrame(() => input.current?.focus());
    // The shell stays mounted across pages, so reload on every open: new, renamed and
    // archived entries show up. The last index stays on screen while the fresh one loads.
    if (!preload) loadIndex(worldId).then(setIndex).catch(() => setIndex((i) => i ?? []));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      } else if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !dialog.current?.open && !document.querySelector("[data-testid=cockpit]")) {
        // N creates from anywhere (T-01.01.06). The cockpit keeps N for "next turn".
        e.preventDefault();
        open("new");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const go = (href: string) => {
    dialog.current?.close();
    // The Run cockpit opens picks inside itself rather than leaving the table.
    const ask = new CustomEvent("dmtool:navigate", { detail: { href }, cancelable: true });
    if (window.dispatchEvent(ask)) router.push(href);
  };

  const results = useMemo(() => (index && mode === "all" ? matchEntities(index, q, 12) : []), [index, q, mode]);
  // Pages and features ("recap", "AI settings", "fog") sit above the entries they match.
  const pages = useMemo(() => (mode === "all" ? matchPages(pageIndex(worldId, campaignId), q) : []), [worldId, campaignId, q, mode]);
  const t = q.trim();
  // Add mode: the search box filters the shelf, or is read as a name or a description.
  const kinds = mode === "new" ? orderedKinds(t, index ?? [], group) : [];
  const readExtra = (text: string, idx: SearchEntry[]) => readQuery(text, idx).extra;
  const pickKind = (k: AddKind, extra: AddExtra = {}) => {
    rememberPick(k.key);
    go(addHref(k.key, { worldId, campaignId, ...extra }));
  };
  const actions: Action[] = mode === "new" ? [] : [
    { id: "npc", label: t ? `New NPC “${t}”` : "New NPC", href: addHref("npc", { worldId, campaignId, name: t }) },
    { id: "place", label: t ? `New place “${t}”` : "New place", href: addHref("location", { worldId, campaignId, name: t }) },
    { id: "add", label: "Add something else…" },
    { id: "idea", label: "Capture an idea", href: `/w/${worldId}/inbox` },
    ...(campaignId ? [{ id: "run", label: "Open the Run screen", href: `/w/${worldId}/c/${campaignId}/run` }] : []),
  ];

  const found = pages.length + results.length;
  const total = mode === "new" ? kinds.length : found + actions.length;
  // Typed something that matched nothing: highlight nothing, so Enter can't create a stray "New NPC".
  const noHit = mode === "all" && !!t && found === 0 && index !== null;
  const shown = noHit && !moved ? -1 : active;
  const choose = (i: number) => {
    if (i < 0) return;
    if (mode === "new") {
      const k = kinds[i];
      if (k) pickKind(k, readExtra(t, index ?? []));
      return;
    }
    if (i < pages.length) go(pages[i].href);
    else if (i < found) go(`/w/${worldId}/lore/${results[i - pages.length].id}`);
    else {
      const a = actions[i - found];
      if (a?.id === "add") {
        setMode("new");
        setActive(0);
      } else if (a?.href) go(a.href);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => open()}
        className="ml-auto flex min-h-10 shrink-0 items-center gap-2 rounded-md border border-border bg-surface-2 px-3 text-sm text-muted hover:text-text sm:min-h-9 md:w-full md:min-w-0 md:max-w-[26rem] md:flex-1 md:shrink"
        aria-keyshortcuts="Control+K Meta+K"
        aria-label="Open search"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3.5 3.5" strokeLinecap="round" />
        </svg>
        <span className="hidden min-w-0 flex-1 truncate text-left whitespace-nowrap md:inline">Search notes, rules, NPCs…</span>
        <kbd className="hidden shrink-0 whitespace-nowrap lg:inline">Ctrl K</kbd>
      </button>
      <button
        type="button"
        onClick={() => open("new")}
        aria-label="Add something new"
        title="Add something new (N)"
        aria-keyshortcuts="N"
        className="flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-md border border-border bg-surface-2 px-2 text-sm font-medium text-muted hover:text-text sm:min-h-9 sm:min-w-9 sm:px-3"
      >
        {/* Drawn, not typed: a typed + sits on the font's baseline, below the word (card #562). */}
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M8 3v10M3 8h10" />
        </svg>
        {/* First-time review fix 7: the button says what it does (word hidden on phones). */}
        <span className="max-sm:hidden">Add</span>
      </button>
      <dialog
        ref={dialog}
        aria-label={mode === "new" ? "Create new" : "Search and commands"}
        className={`ui-pop m-auto ${mode === "new" ? "w-[min(46rem,calc(100vw-1.5rem))]" : "w-[min(40rem,calc(100vw-1.5rem))]"} border bg-surface p-0 text-text backdrop:bg-black/40`}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        <div className="flex flex-col">
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
              setMoved(false);
                      }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                if (shown < 0) setActive(0);
                else setActive((a) => (a + 1) % Math.max(total, 1));
                setMoved(true);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (shown < 0) setActive(Math.max(total - 1, 0));
                else setActive((a) => (a - 1 + total) % Math.max(total, 1));
                setMoved(true);
              } else if (e.key === "Enter") {
                e.preventDefault();
                choose(shown);
              }
            }}
            placeholder={mode === "new" ? "Search, type a name, or describe it: “a smuggler who owes Brann money”" : "Find an NPC, place, secret…"}
            aria-label={mode === "new" ? "Search or name" : "Search"}
            className="min-h-12 border-b border-border bg-transparent px-4 text-base outline-none focus-visible:shadow-[inset_0_-2px_0_var(--accent)]"
          />
          {mode === "new" && (
            <div className="max-h-[84vh] overflow-auto">
              <AddPicker q={t} active={active} onPick={pickKind} onHover={setActive} index={index ?? []} group={group} onGroup={(g) => { setGroup(g); setActive(0); }} />
            </div>
          )}
          <ul hidden={mode === "new"} className="max-h-[60vh] overflow-auto p-1" role="listbox" aria-label="Results">
            {mode === "all" && index === null && <li className="px-3 py-2 text-sm text-muted">Loading…</li>}
            {noHit && <li className="px-3 py-2 text-sm text-muted">No pages or entries match. Use ↓ to make something new.</li>}
            {pages.map((pg, i) => (
              <li key={pg.href} role="option" aria-selected={i === shown}>
                <button
                  type="button"
                  onClick={() => choose(i)}
                  className={`flex w-full items-center gap-2 rounded px-3 py-2 text-left ${i === shown ? "bg-accent-soft" : ""}`}
                >
                  <span className="shrink-0 rounded border border-border px-1.5 text-xs text-muted">Go to</span>
                  <span className="font-medium">{pg.label}</span>
                  <span className="truncate text-sm text-muted">{pg.area}</span>
                </button>
              </li>
            ))}
            {results.map((r, j) => (
              <li key={r.id} role="option" aria-selected={pages.length + j === shown}>
                <button
                  type="button"
                  onClick={() => choose(pages.length + j)}
                  className={`flex w-full items-center gap-2 rounded px-3 py-2 text-left ${pages.length + j === shown ? "bg-accent-soft" : ""}`}
                >
                  <TypeBadge type={r.type} />
                  <span className="font-medium">{r.name}</span>
                  <span className="truncate text-sm text-muted">{r.summary}</span>
                </button>
              </li>
            ))}
            {actions.map((a, j) => (
              <li key={a.id} role="option" aria-selected={found + j === shown}>
                <button
                  type="button"
                  onClick={() => choose(found + j)}
                  className={`w-full rounded px-3 py-2 text-left text-sm text-muted ${found + j === shown ? "bg-accent-soft text-text" : ""}`}
                >
                  {a.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}

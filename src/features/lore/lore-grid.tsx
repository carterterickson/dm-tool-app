"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { rememberMorph } from "./morph";
import { buttonQuiet, input } from "@/components/ui/styles";
import { bulkLore } from "./actions";
import type { ListRow } from "./lore-list";
import { tagClass } from "./tags";
import { EntityTile, toneStyle } from "./type-tone";
import { typeDef } from "./registry";

type Op = { kind: "tag"; tag: string } | { kind: "visibility"; visibility: "dm" | "party" } | { kind: "archive" };

type View = "cards" | "gallery" | "table";
const VIEWS: { key: View; label: string }[] = [
  { key: "cards", label: "Cards" },
  { key: "gallery", label: "Gallery" },
  { key: "table", label: "Table" },
];
const VIEW_KEY = "dmtool:lore-view";
const VIEW_EVENT = "dmtool:lore-view";

/**
 * Cards, a picture-first gallery (bestiary view) or a table (Verdigris lore A + C's ledger). A choice made with the toggle is
 * remembered on this device; until then phones get the table and laptops the cards.
 */
function useView(): [View, (v: View) => void] {
  const view = useSyncExternalStore(
    (on) => {
      const m = window.matchMedia("(min-width: 640px)");
      m.addEventListener("change", on);
      window.addEventListener(VIEW_EVENT, on);
      return () => {
        m.removeEventListener("change", on);
        window.removeEventListener(VIEW_EVENT, on);
      };
    },
    (): View => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(VIEW_KEY);
      } catch {
        /* no storage */
      }
      if (saved === "cards" || saved === "gallery" || saved === "table") return saved;
      return window.matchMedia("(min-width: 640px)").matches ? "cards" : "table";
    },
    (): View => "cards",
  );
  const set = (v: View) => {
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* this visit only */
    }
    window.dispatchEvent(new Event(VIEW_EVENT));
  };
  return [view, set];
}

/** A band in the entry's type color across the top of its card, so a shelf scans by type. */
const edge = (type: string) => ({ borderTopWidth: 3, borderTopColor: toneStyle(type).color });

/** The lore cards or table, with a Select mode for bulk tag, visibility and archive (T-01.01.07). */
/** Card or gallery art: the entry's portrait if it has one, else its type pattern. Morphs into the page banner on open. */
function Art({ id, type, name, src, gallery }: { id: string; type: string; name: string; src?: string; gallery?: boolean }) {
  const box = gallery ? "aspect-[4/5] w-full" : "size-11 rounded-lg sm:h-24 sm:w-full sm:rounded-none";
  return (
    <span data-morph-art={id} className="contents">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
        <img src={src} alt="" loading="lazy" className={`shrink-0 object-cover object-[center_25%] ${box}`} />
      ) : gallery ? (
        <span className={`block ${box}`}>
          <EntityTile type={type} name={name} size="lg" className="rounded-none" />
        </span>
      ) : (
        <EntityTile type={type} name={name} size="card" className="sm:!h-14" />
      )}
    </span>
  );
}

export function LoreGrid({
  worldId,
  rows: initial,
  preview = false,
  portraits = {},
  linkBase,
  readOnly = false,
}: {
  worldId: string;
  rows: ListRow[];
  preview?: boolean;
  portraits?: Record<string, string>;
  /** Where each entry links (default the DM's Lore pages). The players' wiki passes its own. */
  linkBase?: string;
  /** The players' wiki: the same views, without Select and its bulk actions. */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const base = linkBase ?? `/w/${worldId}/lore`;
  // Preview keeps its own copy; the real page shows the rows each refresh brings.
  const [local, setRows] = useState(initial);
  const rows = preview ? local : initial;
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [tag, setTag] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [view, setView] = useView();
  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const run = (op: Op, label: string) =>
    start(async () => {
      setMsg(null);
      const ids = [...picked];
      try {
        let n = ids.length;
        if (!preview) {
          // The server takes 200 at a time, so send big selections in batches.
          n = 0;
          for (let i = 0; i < ids.length; i += 200) n += await bulkLore({ worldId, ids: ids.slice(i, i + 200), op });
        }
        if (preview) {
          if (op.kind === "archive") setRows((r) => r.filter((x) => !picked.has(x.id)));
          if (op.kind === "tag") setRows((r) => r.map((x) => (picked.has(x.id) && !x.tags.includes(op.tag) ? { ...x, tags: [...x.tags, op.tag] } : x)));
        } else router.refresh();
        setMsg({ ok: true, text: `${label}: ${n} ${n === 1 ? "entry" : "entries"}.` });
        setPicked(new Set());
        if (op.kind === "tag") setTag("");
      } catch (e) {
        setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work. Try again." });
      }
    });
  const cleanTag = tag.trim().toLowerCase().replace(/^#/, "");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted">{selecting ? `${picked.size} selected` : `${rows.length} shown`}</span>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="View" className="flex rounded-md border border-border bg-surface p-0.5">
            {VIEWS.map(({ key: v, label }) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-8 rounded px-2.5 text-sm ${view === v ? "bg-accent-soft font-semibold text-text" : "text-muted hover:text-text"}`}>
                {label}
              </button>
            ))}
          </div>
          {selecting && (
            <button type="button" className={`${buttonQuiet} min-h-9`} onClick={() => setPicked(picked.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)))}>
              {picked.size === rows.length ? "Select none" : "Select all"}
            </button>
          )}
          {!readOnly && (
            <button type="button" aria-pressed={selecting} className={`${buttonQuiet} min-h-9`} onClick={() => { setSelecting(!selecting); setPicked(new Set()); setMsg(null); }}>
              {selecting ? "Done" : "Select"}
            </button>
          )}
        </div>
      </div>
      {selecting && picked.size > 0 && (
        <div role="toolbar" aria-label="Bulk actions" className="sticky top-14 z-[5] flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-2 shadow-sm">
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (cleanTag) run({ kind: "tag", tag: cleanTag }, `Tagged #${cleanTag}`);
            }}
          >
            <input value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag to add" placeholder="#tag" className={`${input} min-h-9 w-28`} />
            <button disabled={pending || !cleanTag} className={`${buttonQuiet} min-h-9`}>Add tag</button>
          </form>
          <button type="button" disabled={pending} className={`${buttonQuiet} min-h-9`} onClick={() => run({ kind: "visibility", visibility: "party" }, "Shared with the party")}>
            Share with party
          </button>
          <button type="button" disabled={pending} className={`${buttonQuiet} min-h-9`} onClick={() => run({ kind: "visibility", visibility: "dm" }, "Made DM only")}>
            DM only
          </button>
          <button type="button" disabled={pending} className={`${buttonQuiet} min-h-9 text-bad`} onClick={() => run({ kind: "archive" }, "Archived")}>
            Archive
          </button>
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p>}
      {view === "table" ? (
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="hidden border-b border-border text-xs text-muted sm:table-header-group">
              <tr>
                {selecting && <th scope="col" className="w-10 px-3 py-2"><span className="sr-only">Selected</span></th>}
                <th scope="col" className="px-3 py-2 font-semibold">Name</th>
                <th scope="col" className="px-3 py-2 font-semibold">Type</th>
                <th scope="col" className="hidden px-3 py-2 font-semibold md:table-cell">Summary</th>
                <th scope="col" className="hidden px-3 py-2 font-semibold lg:table-cell">Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id} className={`relative transition-colors hover:bg-surface-2 ${picked.has(r.id) ? "bg-accent-soft" : ""}`}>
                  {selecting && (
                    <td className="w-10 px-3 py-2">
                      <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} className="size-4 accent-[var(--accent)] after:absolute after:inset-0" />
                    </td>
                  )}
                  <td className="w-full max-w-0 px-3 py-2 sm:w-auto sm:max-w-none">
                    <span className="flex min-w-0 items-center gap-3">
                      {portraits[r.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
                        <img src={portraits[r.id]} alt="" loading="lazy" width={32} height={32} className="size-8 shrink-0 rounded-md object-cover object-[center_25%]" />
                      ) : (
                        <EntityTile type={r.type} name={r.name} size="sm" />
                      )}
                      <span className="flex min-w-0 flex-col">
                        {selecting ? (
                          <span className="truncate font-semibold">{r.name}</span>
                        ) : (
                          <Link href={`${base}/${r.id}`} className="truncate font-semibold after:absolute after:inset-0 hover:underline">
                            {r.name}
                          </Link>
                        )}
                        <span className="truncate text-xs text-muted md:hidden">
                          <span className="font-semibold sm:hidden" style={{ color: toneStyle(r.type).color }}>
                            {typeDef(r.type).label}
                            {r.summary ? " · " : ""}
                          </span>
                          {r.summary}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="hidden px-3 py-2 whitespace-nowrap sm:table-cell">
                    <span className="text-xs font-semibold" style={{ color: toneStyle(r.type).color }}>{typeDef(r.type).label}</span>
                    {r.status && !["alive", "intact", "active", "open"].includes(r.status) && <span className="block text-xs text-muted">{r.status}</span>}
                  </td>
                  <td className="hidden px-3 py-2 text-muted md:table-cell">
                    <span className="line-clamp-1">{r.summary}</span>
                  </td>
                  <td className="hidden px-3 py-2 lg:table-cell">
                    <span className="flex flex-wrap gap-1">
                      {r.tags.slice(0, 3).map((t) => (
                        <span key={t} className={`${tagClass(t)} rounded-full px-1.5 text-[11px]`}>
                          #{t}
                        </span>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : view === "gallery" ? (
        <ul aria-label="Gallery" onClickCapture={rememberMorph} className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {rows.map((r) => {
            const tone = toneStyle(r.type).color;
            const body = (
              <>
                {selecting && <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} className="absolute top-2 left-2 z-[1] size-4 accent-[var(--accent)]" />}
                <Art id={r.id} type={r.type} name={r.name} src={portraits[r.id]} gallery />
                <span className="flex flex-col gap-0.5 border-t-4 p-3" style={{ borderTopColor: tone }}>
                  <span className="text-xs font-semibold" style={{ color: tone }}>{typeDef(r.type).label}</span>
                  <span className="font-display text-lg leading-tight font-semibold">{r.name}</span>
                  {r.summary && <span className="line-clamp-2 text-sm text-muted">{r.summary}</span>}
                </span>
              </>
            );
            const card = `group relative flex h-full flex-col overflow-hidden rounded-xl border bg-surface shadow-sm transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-accent hover:shadow-md ${picked.has(r.id) ? "border-accent" : "border-border"}`;
            return (
              <li key={r.id}>
                {selecting ? (
                  <label className={`${card} cursor-pointer`}>{body}</label>
                ) : (
                  <Link href={`${base}/${r.id}`} className={card}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <ul onClickCapture={rememberMorph} className="stagger grid gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4">
          {rows.map((r) => {
            const body = (
              <>
                {selecting && <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.name}`} className="mt-1 size-4 shrink-0 accent-[var(--accent)] sm:absolute sm:top-2 sm:left-2 sm:mt-0" />}
                <Art id={r.id} type={r.type} name={r.name} src={portraits[r.id]} />
                {/* Card header (pick A, #294): name with its type label, status on the right, a line under it on wider screens. */}
                <span className="flex min-w-0 flex-1 flex-col gap-1 sm:gap-0">
                  <span className="flex items-center justify-between gap-2 sm:border-b sm:border-border sm:px-3 sm:py-2.5">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold">{r.name}</span>
                      <span className="rounded border px-1.5 py-px text-[11px] font-semibold" style={{ color: toneStyle(r.type).color, borderColor: "color-mix(in srgb, currentColor 45%, transparent)" }}>
                        {typeDef(r.type).label}
                      </span>
                    </span>
                    {r.status && !["alive", "intact", "active", "open"].includes(r.status) && <span className="shrink-0 text-xs text-muted">{r.status}</span>}
                  </span>
                  {(r.summary || r.tags.length > 0) && (
                    <span className="flex flex-col gap-1 sm:px-3 sm:py-2.5">
                      {r.summary && <span className="story line-clamp-2 text-sm text-muted">{r.summary}</span>}
                      {r.tags.length > 0 && (
                        <span className="flex flex-wrap gap-1">
                          {r.tags.slice(0, 4).map((t) => (
                            <span key={t} className={`${tagClass(t)} rounded-full px-1.5 text-[11px]`}>
                              #{t}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  )}
                </span>
              </>
            );
            const card = `relative flex h-full gap-3 overflow-hidden rounded-xl border bg-surface p-3 transition-colors hover:border-accent sm:flex-col sm:gap-0 sm:p-0 ${picked.has(r.id) ? "border-accent" : "border-border"}`;
            return (
              <li key={r.id}>
                {selecting ? (
                  <label className={`${card} cursor-pointer`} style={edge(r.type)}>{body}</label>
                ) : (
                  <Link href={`${base}/${r.id}`} className={card} style={edge(r.type)}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

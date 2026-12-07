"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { TypeBadge } from "./mention-textarea";
import { RECENT_MAX, favKey, liveOnly, pushRecent, readSeen, recentKey, toggleFav, type Seen } from "./recent";

// localStorage as an external store, so every component on the page sees the same list.
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
};
const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
};
const write = (key: string, list: Seen[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* convenience only */
  }
  listeners.forEach((fn) => fn());
};
function useSeen(key: string): Seen[] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => "[]");
  return readSeen(raw);
}

/** Records a visit to an entity page. Renders nothing. */
export function TrackView({ worldId, item }: { worldId: string; item: Seen }) {
  useEffect(() => {
    const key = recentKey(worldId);
    write(key, pushRecent(readSeen(read(key)), item));
  }, [worldId, item.id, item.name, item.type]); // eslint-disable-line react-hooks/exhaustive-deps -- item is rebuilt each render
  return null;
}

/** Star toggle on an entity page. */
export function FavoriteButton({ worldId, item }: { worldId: string; item: Seen }) {
  const key = favKey(worldId);
  const favs = useSeen(key);
  const on = favs.some((f) => f.id === item.id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Remove from favorites" : "Add to favorites"}
      title={on ? "Remove from favorites" : "Add to favorites"}
      onClick={() => write(key, toggleFav(readSeen(read(key)), item))}
      className={`grid min-h-11 min-w-11 shrink-0 place-items-center sm:min-h-9 sm:min-w-9 rounded-md border border-border text-lg ${on ? "text-warn" : "text-muted hover:text-text"}`}
    >
      {on ? "★" : "☆"}
    </button>
  );
}

/** Favorites and recently viewed, above the lore list. Hidden until there is something to show. */
export function QuickLore({ worldId, known, linkBase }: { worldId: string; known: Seen[]; /** Where chips link (default the DM's Lore pages). */ linkBase?: string }) {
  const map = new Map(known.map((k) => [k.id, { name: k.name, type: k.type }]));
  const favs = liveOnly(useSeen(favKey(worldId)), map);
  const recent = liveOnly(useSeen(recentKey(worldId)), map).filter((r) => !favs.some((f) => f.id === r.id)).slice(0, RECENT_MAX);
  if (!favs.length && !recent.length) return null;
  const row = (label: string, list: Seen[]) =>
    list.length > 0 && (
      <nav aria-label={label} className="flex flex-col gap-1.5">
        <h2 className="eyebrow">{label}</h2>
        {/* Phones swipe the row (no visible bar); laptops wrap it, so nothing scrolls sideways. */}
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
          {list.map((s) => (
            <li key={s.id} className="max-w-[16rem] shrink-0">
              <Link href={`${linkBase ?? `/w/${worldId}/lore`}/${s.id}`} className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-sm hover:border-accent">
                <TypeBadge type={s.type} />
                <span className="truncate">{s.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  return (
    <div className="flex flex-col gap-3">
      {row("Favorites", favs)}
      {row("Recently viewed", recent)}
    </div>
  );
}

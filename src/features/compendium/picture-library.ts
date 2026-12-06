"use server";

// Picture library for homebrew entries, bundled with the app so searches are instant and offline:
// - painted portraits from Battle for Wesnoth (GPL v2+ / CC BY-SA 4.0), files in public/art/portraits,
//   made by scripts/portrait-art.mjs;
// - 4,100 fantasy icons from game-icons.net (CC BY 3.0), the fallback when no portrait fits.
// Both are credited under the picker and on /credits.

import { z } from "zod";
import { createClient, getUser } from "@/lib/supabase/server";
import icons from "@iconify-json/game-icons/icons.json";
import art from "./art-catalog.json";
import { findArt, findIcons, titleOf } from "./picture-search";

/** `body` is the icon's SVG markup inside a `viewBox` of 0 0 size size. */
export type LibraryPicture = { id: string; title: string; body: string; size: number };
/** A painted portrait; `src` is its path on this site. */
export type LibraryArt = { id: string; title: string; src: string };
/** A picture the importer cut from one of the DM's own books; `src` is a short-lived signed URL. */
export type BookArt = { id: string; title: string; src: string; book: string };

const set = icons as { icons: Record<string, { body: string; width?: number }>; width?: number };
const NAMES = Object.keys(set.icons);
const ART = art.pictures;

/**
 * Pictures from the DM's own books whose name matches every word of the search, best first.
 * Private: RLS and the bucket's policies limit both rows and files to their owner.
 */
async function findBookArt(q: string, limit: number): Promise<BookArt[]> {
  if (!(await getUser())) return [];
  const words = q
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 5);
  if (!words.length) return [];
  const supabase = await createClient();
  let query = supabase.from("book_art").select("id, title, path, content_sources(title)");
  for (const w of words) query = query.ilike("title", `%${w.replace(/[%_\\]/g, "")}%`);
  const { data } = await query.order("title").limit(limit);
  const rows = data ?? [];
  if (!rows.length) return [];
  const { data: signed } = await supabase.storage.from("book-art").createSignedUrls(rows.map((r) => r.path), 3600);
  const urls = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  const name = q.trim().toLowerCase();
  return rows
    .flatMap((r) => {
      const src = urls.get(r.path);
      const book = (r.content_sources as { title?: string } | null)?.title ?? "";
      return src ? [{ id: r.id, title: r.title, src, book }] : [];
    })
    .sort((a, b) => Number(b.title.toLowerCase() === name) - Number(a.title.toLowerCase() === name));
}

/** Up to `limit` icons and `artLimit` portraits for a search, and the DM's own book art. */
export async function searchPictures(raw: string, limit = 24, artLimit = 8): Promise<{ pictures: LibraryPicture[]; art: LibraryArt[]; books: BookArt[] }> {
  const q = z.string().trim().min(2).max(60).safeParse(raw);
  if (!q.success) return { pictures: [], art: [], books: [] };
  const n = Math.min(Math.max(1, Math.floor(limit)), 60);
  const a = Math.min(Math.max(0, Math.floor(artLimit)), 48);
  return {
    pictures: findIcons(NAMES, q.data, n).map((id) => ({ id, title: titleOf(id), body: set.icons[id].body, size: set.icons[id].width ?? set.width ?? 512 })),
    art: findArt(ART, q.data, a).map((e) => ({ id: e.id, title: e.title, src: `/art/portraits/${e.id}.webp` })),
    books: await findBookArt(q.data, a),
  };
}

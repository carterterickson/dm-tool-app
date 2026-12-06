"use server";

// Picture library for homebrew entries, bundled with the app so searches are instant and offline:
// - painted portraits from Battle for Wesnoth (GPL v2+ / CC BY-SA 4.0), files in public/art/portraits,
//   made by scripts/portrait-art.mjs;
// - 4,100 fantasy icons from game-icons.net (CC BY 3.0), the fallback when no portrait fits.
// Both are credited under the picker and on /credits.

import { z } from "zod";
import icons from "@iconify-json/game-icons/icons.json";
import art from "./art-catalog.json";
import { findArt, findIcons, titleOf } from "./picture-search";

/** `body` is the icon's SVG markup inside a `viewBox` of 0 0 size size. */
export type LibraryPicture = { id: string; title: string; body: string; size: number };
/** A painted portrait; `src` is its path on this site. */
export type LibraryArt = { id: string; title: string; src: string };

const set = icons as { icons: Record<string, { body: string; width?: number }>; width?: number };
const NAMES = Object.keys(set.icons);
const ART = art.pictures;

/** Up to `limit` icons and `artLimit` portraits for a search. */
export async function searchPictures(raw: string, limit = 24, artLimit = 8): Promise<{ pictures: LibraryPicture[]; art: LibraryArt[] }> {
  const q = z.string().trim().min(2).max(60).safeParse(raw);
  if (!q.success) return { pictures: [], art: [] };
  const n = Math.min(Math.max(1, Math.floor(limit)), 60);
  const a = Math.min(Math.max(0, Math.floor(artLimit)), 48);
  return {
    pictures: findIcons(NAMES, q.data, n).map((id) => ({ id, title: titleOf(id), body: set.icons[id].body, size: set.icons[id].width ?? set.width ?? 512 })),
    art: findArt(ART, q.data, a).map((e) => ({ id: e.id, title: e.title, src: `/art/portraits/${e.id}.webp` })),
  };
}

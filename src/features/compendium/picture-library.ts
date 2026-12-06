"use server";

// Picture library for homebrew entries: 4,100 fantasy icons from game-icons.net (CC BY 3.0,
// credited under the picker). Bundled with the app, so searches are instant and offline.

import { z } from "zod";
import icons from "@iconify-json/game-icons/icons.json";
import { findIcons, titleOf } from "./picture-search";

/** `body` is the icon's SVG markup inside a `viewBox` of 0 0 size size. */
export type LibraryPicture = { id: string; title: string; body: string; size: number };

const set = icons as { icons: Record<string, { body: string; width?: number }>; width?: number };
const NAMES = Object.keys(set.icons);

/** Up to `limit` icons for a search. */
export async function searchPictures(raw: string, limit = 24): Promise<{ pictures: LibraryPicture[] }> {
  const q = z.string().trim().min(2).max(60).safeParse(raw);
  if (!q.success) return { pictures: [] };
  const n = Math.min(Math.max(1, Math.floor(limit)), 60);
  return {
    pictures: findIcons(NAMES, q.data, n).map((id) => ({ id, title: titleOf(id), body: set.icons[id].body, size: set.icons[id].width ?? set.width ?? 512 })),
  };
}

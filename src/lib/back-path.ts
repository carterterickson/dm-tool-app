// "Save takes me back where I came from" (review #542): an edit link can carry ?back=<path>.
// Only a path inside the same world is kept, so the param can't send anyone off-site.

/** The safe in-world path from a ?back= value, or null. */
export function backPath(worldId: string, raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 400) return null;
  if (!raw.startsWith(`/w/${worldId}/`) || raw.includes("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return null;
  return raw;
}

/** An entry's edit page that returns to `back` after Save or Cancel. */
export function editHref(worldId: string, id: string, back?: string, hash = ""): string {
  return `/w/${worldId}/lore/${id}/edit${back ? `?back=${encodeURIComponent(back)}` : ""}${hash}`;
}

/**
 * True when a URL has a malformed id where a page expects one, like /w/undefined
 * or a link cut off mid-paste. Those pages would ask Postgres for a non-uuid and
 * crash ("Something broke"); the proxy sends them to "Not found" instead.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ID_AFTER = new Set(["w", "c", "s", "maps", "sites", "encounters", "view", "e", "wiki", "lore"]);
/** Fixed page names that sit where an id usually goes, like /lore/duplicates. A unit test checks this against src/app. */
export const NOT_AN_ID = new Set(["new", "duplicates", "graph", "merge", "build"]);

export function badIdInPath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  // /play/<campaign>/... is a campaign id, but /play alone is the table list.
  if (parts[0] === "play" && parts[1] && !UUID.test(parts[1])) return true;
  // Only world pages and the library use these id slots.
  if (parts[0] !== "w" && parts[0] !== "library" && parts[0] !== "play") return false;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!ID_AFTER.has(parts[i])) continue;
    if (parts[i] === "e" && parts[0] !== "library") continue;
    if (parts[i] === "view" && parts[i - 1] !== "players") continue;
    let id: string;
    try {
      id = decodeURIComponent(parts[i + 1]);
    } catch {
      return true; // a broken %-escape is never an id
    }
    if (NOT_AN_ID.has(id)) continue;
    if (!UUID.test(id)) return true;
  }
  return false;
}

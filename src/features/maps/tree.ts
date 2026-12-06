// Which map sits inside which (maps.parent_id, or a pin on a bigger map that opens it), so the
// Maps page can start at the world and drill down. Pure, so it is unit-tested.
import { mapScale, SCALES } from "./scale";

export type TreeMap = { id: string; kind: string; name: string; tags: string[]; scale?: string | null; parentId?: string | null };

const rank = (m: TreeMap) => SCALES.findIndex((s) => s.key === mapScale(m));
const bySize = (a: TreeMap, b: TreeMap) => rank(a) - rank(b) || a.name.localeCompare(b.name);

/** Small maps (a building, a room) open straight away; bigger ones open a view of what's inside. */
export const drillsIn = (m: TreeMap, childCount: number) => childCount > 0 || rank(m) <= 2;

export function mapTree<T extends TreeMap>(maps: T[]) {
  const byId = new Map(maps.map((m) => [m.id, m]));
  const parent = new Map<string, string | null>();
  for (const m of maps) parent.set(m.id, m.parentId && m.parentId !== m.id && byId.has(m.parentId) ? m.parentId : null);
  // Break loops (A inside B inside A): the map that closes the loop becomes a root.
  for (const m of maps) {
    const seen = new Set([m.id]);
    for (let p = parent.get(m.id); p; p = parent.get(p) ?? null) {
      if (seen.has(p)) {
        parent.set(m.id, null);
        break;
      }
      seen.add(p);
    }
  }
  const children = (id: string | null) => maps.filter((m) => (parent.get(m.id) ?? null) === id).sort(bySize);
  const roots = children(null);
  /** Path from the top down to this map, the map itself last. */
  const trail = (id: string) => {
    const out: T[] = [];
    for (let at: string | null | undefined = id; at; at = parent.get(at)) {
      const m = byId.get(at);
      if (!m) break;
      out.unshift(m);
    }
    return out;
  };
  return { byId, children, roots, top: roots[0] ?? null, trail };
}

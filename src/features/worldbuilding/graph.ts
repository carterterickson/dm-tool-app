// Pantheon relations (T-02.04.02) and the cosmology diagram (T-02.10.02). Pure, so it is unit-tested.

import { MENTION } from "@/lib/markdown";
import { PLANE_KINDS } from "./types";

export type GraphRow = { id: string; name: string; type: string; summary: string; status: string; fields: Record<string, string> };

export type Edge = { from: string; to: string; label: string };

/** Each line "@[Name](id) rival" becomes an edge labelled with the words around the mention. */
export function mentionEdges(from: string, text: string | undefined): Edge[] {
  if (!text) return [];
  const edges: Edge[] = [];
  for (const line of text.split("\n")) {
    const found = [...line.matchAll(new RegExp(MENTION.source, "g"))];
    if (!found.length) continue;
    const label = line
      .replace(new RegExp(MENTION.source, "g"), "")
      .replace(/^[-*•\s:]+|[\s:,.-]+$/g, "")
      .trim()
      .slice(0, 60);
    for (const m of found) if (m[2] !== from) edges.push({ from, to: m[2], label });
  }
  return edges;
}

/** Undirected edges with duplicates (A→B and B→A) merged. Keeps the first label found. */
export function dedupe(edges: Edge[]): Edge[] {
  const seen = new Map<string, Edge>();
  for (const e of edges) {
    const key = [e.from, e.to].sort().join("|");
    const had = seen.get(key);
    if (!had) seen.set(key, e);
    else if (!had.label && e.label) seen.set(key, { ...had, label: e.label });
  }
  return [...seen.values()];
}

const RIVAL = /rival|enemy|foe|hate|war|feud/i;
const ALLY = /ally|friend|lover|spouse|consort|sibling|parent|child|mother|father|daughter|son|twin/i;

export function relationTone(label: string): "ally" | "rival" | "other" {
  return RIVAL.test(label) ? "rival" : ALLY.test(label) ? "ally" : "other";
}

export type PantheonCard = GraphRow & { domains: string[]; churches: GraphRow[]; relations: (Edge & { name: string; tone: string })[] };

/** Builds the pantheon grid: each deity with domains, churches and relations both ways. */
export function pantheon(rows: GraphRow[]): { cards: PantheonCard[]; domains: [string, number][]; edges: Edge[] } {
  const deities = rows.filter((r) => r.type === "deity");
  const names = new Map(deities.map((d) => [d.id, d.name]));
  const edges = dedupe(deities.flatMap((d) => mentionEdges(d.id, d.fields.relations))).filter((e) => names.has(e.to));
  const domainCount = new Map<string, number>();
  const cards = deities
    .map((d) => {
      const domains = (d.fields.domains ?? "")
        .split(/[,/;]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      for (const x of domains) domainCount.set(x, (domainCount.get(x) ?? 0) + 1);
      const relations = edges
        .filter((e) => e.from === d.id || e.to === d.id)
        .map((e) => {
          const other = e.from === d.id ? e.to : e.from;
          return { ...e, name: names.get(other) ?? "?", tone: relationTone(e.label), to: other, from: d.id };
        });
      return { ...d, domains, churches: rows.filter((r) => r.type === "church" && r.fields.deity === d.id), relations };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { cards, domains: [...domainCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), edges };
}

export type Node = { id: string; name: string; kind: string; x: number; y: number; ring: number };

/** Ring for each plane kind: material at the center, outer planes on the outside. */
const RING: Record<string, number> = { material: 0, transitive: 1, inner: 2, demiplane: 2, outer: 3, other: 3 };

/**
 * Concentric layout for the cosmology diagram in a 0–1000 square: material planes in the
 * middle, then transitive, inner/demiplanes, then outer planes. Deterministic.
 */
export function cosmosLayout(planes: GraphRow[]): { nodes: Node[]; edges: Edge[]; rings: number[] } {
  const byRing = new Map<number, GraphRow[]>();
  for (const p of [...planes].sort((a, b) => a.name.localeCompare(b.name))) {
    const kind = PLANE_KINDS.includes(p.fields.kind) ? p.fields.kind : "other";
    const ring = RING[kind];
    byRing.set(ring, [...(byRing.get(ring) ?? []), p]);
  }
  const used = [...byRing.keys()].sort();
  const radii = [0, 170, 300, 430];
  const nodes: Node[] = [];
  // Outer nodes share one set of evenly spaced directions, so no two sit on the same spoke.
  const outer = used.filter((r) => r > 0).flatMap((r) => byRing.get(r)!);
  let k = 0;
  for (const ring of used) {
    const list = byRing.get(ring)!;
    list.forEach((p, i) => {
      const r = ring === 0 ? (list.length === 1 ? 0 : 80) : radii[ring];
      const angle = ring === 0 ? -Math.PI / 2 + (2 * Math.PI * i) / list.length : -Math.PI / 2 + (2 * Math.PI * k++) / outer.length;
      nodes.push({
        id: p.id,
        name: p.name,
        kind: p.fields.kind || "other",
        ring,
        x: Math.round(500 + r * Math.cos(angle)),
        y: Math.round(500 + r * Math.sin(angle)),
      });
    });
  }
  const ids = new Set(nodes.map((n) => n.id));
  const edges = dedupe(planes.flatMap((p) => mentionEdges(p.id, p.fields.connections))).filter((e) => ids.has(e.to));
  return { nodes, edges, rings: used.filter((r) => r > 0).map((r) => radii[r]) };
}

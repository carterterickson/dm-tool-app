// Family tree (T-01.05.04) built from family relations. "@[Ilse](id) mother" on Mira means
// Ilse is Mira's mother. Pure, so it is unit-tested.

import type { RelEdge, RelRow } from "./relations";

type Rel = { gen: number; parent?: boolean; child?: boolean; spouse?: boolean };

const RULES: [RegExp, Rel][] = [
  [/great[- ]?grand(mother|father|parent)/i, { gen: -3 }],
  [/great[- ]?grand(son|daughter|child)/i, { gen: 3 }],
  [/grand(mother|father|parent|ma|pa)/i, { gen: -2 }],
  [/grand(son|daughter|child)/i, { gen: 2 }],
  [/\b(step)?(mother|father|parent|mum|mom|dad)\b/i, { gen: -1, parent: true }],
  [/\b(step)?(son|daughter|child)\b/i, { gen: 1, child: true }],
  [/\b(aunt|uncle)\b/i, { gen: -1 }],
  [/\b(niece|nephew)\b/i, { gen: 1 }],
  [/\b(spouse|husband|wife|married|consort)\b/i, { gen: 0, spouse: true }],
  [/\b(sister|brother|sibling|twin|cousin)\b/i, { gen: 0 }],
];

export function familyRel(label: string): Rel | null {
  // Only the head counts: "husband — father of her children" is a spouse.
  const head = label.split(/[—–:,(]/)[0];
  for (const [re, r] of RULES) if (re.test(head)) return r;
  return null;
}

export type FamilyPerson = {
  id: string;
  name: string;
  type: string;
  gen: number;
  relation: string;
  parents: { id: string; adopted: boolean; tie?: "step" | "foster" }[];
  spouses: string[];
};

export type FamilyTree = { root: string; generations: { gen: number; label: string; people: FamilyPerson[] }[]; unknownParents: string[] };

const GEN_LABEL: Record<string, string> = { "-3": "Great-grandparents", "-2": "Grandparents", "-1": "Parents' generation", "0": "Same generation", "1": "Children's generation", "2": "Grandchildren", "3": "Great-grandchildren" };

/** Everyone reachable from `root` through family ties, placed by generation. */
export function familyTree(rows: RelRow[], edges: RelEdge[], root: string): FamilyTree | null {
  const byId = new Map(rows.map((r) => [r.id, r]));
  if (!byId.has(root)) return null;
  const fam = edges
    .filter((e) => e.kind === "family" || familyRel(e.label))
    .map((e) => ({ ...e, rel: familyRel(e.label) }))
    .filter((e): e is typeof e & { rel: Rel } => !!e.rel);
  const gen = new Map<string, number>([[root, 0]]);
  const relation = new Map<string, string>([[root, ""]]);
  const queue = [root];
  while (queue.length) {
    const at = queue.shift()!;
    for (const e of fam) {
      let other: string | null = null;
      let g = 0;
      if (e.from === at) [other, g] = [e.to, gen.get(at)! + e.rel.gen];
      else if (e.to === at) [other, g] = [e.from, gen.get(at)! - e.rel.gen];
      if (!other || gen.has(other)) continue;
      gen.set(other, g);
      relation.set(other, at === root ? (e.from === root ? e.label.split(/[—–,(]/)[0].trim() : "") : "");
      queue.push(other);
    }
  }
  const parents = new Map<string, FamilyPerson["parents"]>();
  const spouses = new Map<string, Set<string>>();
  const addParent = (child: string, parent: string, label: string) => {
    const list = parents.get(child) ?? [];
    const head = label.split(/[—–:,(]/)[0];
    const tie = /step/i.test(head) ? "step" : /foster/i.test(head) ? "foster" : undefined;
    if (!list.some((p) => p.id === parent)) list.push({ id: parent, adopted: /adopt/i.test(head), ...(tie ? { tie } : {}) });
    parents.set(child, list);
  };
  for (const e of fam) {
    if (!gen.has(e.from) || !gen.has(e.to)) continue;
    if (e.rel.parent) addParent(e.from, e.to, e.label);
    if (e.rel.child) addParent(e.to, e.from, e.label);
    if (e.rel.spouse) {
      spouses.set(e.from, (spouses.get(e.from) ?? new Set()).add(e.to));
      spouses.set(e.to, (spouses.get(e.to) ?? new Set()).add(e.from));
    }
  }
  const people: FamilyPerson[] = [...gen].map(([id, g]) => {
    const r = byId.get(id)!;
    return { id, name: r.name, type: r.type, gen: g, relation: relation.get(id) ?? "", parents: parents.get(id) ?? [], spouses: [...(spouses.get(id) ?? [])] };
  });
  // Spouses sit side by side: order each row by first appearance, pulling a spouse next to their partner.
  const gens = [...new Set(people.map((p) => p.gen))].sort((a, b) => a - b);
  const generations = gens.map((g) => {
    const row = people.filter((p) => p.gen === g);
    const ordered: FamilyPerson[] = [];
    for (const p of row) {
      if (ordered.includes(p)) continue;
      ordered.push(p);
      for (const s of p.spouses) {
        const sp = row.find((x) => x.id === s);
        if (sp && !ordered.includes(sp)) ordered.push(sp);
      }
    }
    return { gen: g, label: GEN_LABEL[String(g)] ?? (g < 0 ? `${-g} generations up` : `${g} generations down`), people: ordered };
  });
  // The root and their siblings when no one above them is known yet.
  const unknownParents = gens[0] >= 0 ? people.filter((p) => p.gen === 0 && !p.parents.length).map((p) => p.id) : [];
  return { root, generations, unknownParents };
}

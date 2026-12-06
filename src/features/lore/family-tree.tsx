"use client";

import Link from "next/link";
import { familyTree } from "./family";
import type { RelEdge, RelRow } from "./relations";

/** Family tree (T-01.05.04): generations as rows, spouses side by side, adoption and unknown parents marked. */
export function FamilyTreeView({ worldId, rows, edges, root, preview }: { worldId: string; rows: RelRow[]; edges: RelEdge[]; root?: string; preview?: boolean }) {
  const tree = root ? familyTree(rows, edges, root) : null;
  const name = (id: string) => rows.find((r) => r.id === id)?.name ?? "Unknown";
  if (!tree || (tree.generations.length === 1 && tree.generations[0].people.length === 1)) {
    return (
      <p className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">
        {root ? `No family recorded for ${name(root)} yet.` : "Pick someone to see their family."} Add lines like “@Ilse sister” or “@Vera mother” to their Relationships.
      </p>
    );
  }
  return (
    <ol aria-label={`Family of ${name(tree.root)}`} className="flex flex-col gap-2">
      {tree.generations.map((g) => (
        <li key={g.gen} className="flex flex-col gap-1.5">
          <h3 className="eyebrow">{g.label}</h3>
          <ul className="flex flex-wrap items-stretch gap-2">
            {g.people.map((p, i) => {
              const spouseBefore = i > 0 && g.people[i - 1].spouses.includes(p.id);
              return (
                <li key={p.id} className="flex items-center gap-2">
                  {spouseBefore && (
                    <span aria-label="married to" className="text-muted">
                      ⚭
                    </span>
                  )}
                  <div className={`flex min-w-36 flex-col rounded-lg border p-2 text-sm ${p.id === tree.root ? "border-accent bg-accent-soft" : "border-border bg-surface"}`} data-testid="family-person">
                    {preview ? (
                      <span className="font-medium">{p.name}</span>
                    ) : (
                      <Link href={`/w/${worldId}/lore/${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                    )}
                    {p.relation && <span className="text-xs text-muted">{p.relation}</span>}
                    {p.parents.length > 0 && (
                      <span className="text-xs text-muted">
                        child of {p.parents.map((x) => `${name(x.id)}${x.adopted ? " (adopted)" : x.tie === "step" ? " (step)" : x.tie === "foster" ? " (foster)" : ""}`).join(" & ")}
                      </span>
                    )}
                    {tree.unknownParents.includes(p.id) && <span className="text-xs text-warn">Parents unknown</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

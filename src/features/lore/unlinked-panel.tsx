"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { TypeBadge } from "./mention-textarea";

export type UnlinkedRow = { id: string; name: string; type: string; dm: boolean; hits: string[] };

/** Notes that name this entity without linking it, with one button to link them all (T-01.04.04). */
export function UnlinkedMentions({ worldId, name, rows, linkAll }: { worldId: string; name: string; rows: UnlinkedRow[]; linkAll: () => Promise<number> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!rows.length && !done) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="unlinked">
      <div className="flex items-center justify-between gap-3">
        <h2 id="unlinked" className="eyebrow">
          Unlinked mentions ({rows.length})
        </h2>
        {rows.length > 0 && (
          <button
            type="button"
            disabled={pending}
            className={`${buttonQuiet} min-h-9`}
            onClick={() =>
              start(async () => {
                setError(null);
                try {
                  const n = await linkAll();
                  setDone(`Linked ${n} mention${n === 1 ? "" : "s"} of ${name}.`);
                  router.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Couldn't link them. Try again.");
                }
              })
            }
          >
            {pending ? "Linking…" : "Link all"}
          </button>
        )}
      </div>
      {done && <p role="status" className="text-sm text-good">{done}</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {rows.length > 0 && (
        <>
          <p className="text-sm text-muted">These notes name {name} without a link.</p>
          <ul className="flex flex-col gap-2">
            {rows.map((r) => (
              <li key={`${r.id}:${r.dm}`} className="rounded-lg border border-border bg-surface px-3 py-2">
                <Link href={`/w/${worldId}/lore/${r.id}`} className="flex items-center gap-2 font-medium hover:underline">
                  <TypeBadge type={r.type} />
                  {r.name}
                  {r.dm && <span className="text-xs font-normal text-muted">(DM notes)</span>}
                </Link>
                {r.hits.map((h) => (
                  <p key={h} className="mt-1 line-clamp-2 text-sm text-muted">
                    {h}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

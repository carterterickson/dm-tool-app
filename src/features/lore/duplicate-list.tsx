"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { input } from "@/components/ui/styles";
import { CONNECTIONS } from "./connections";
import { markNotDuplicate, markRelated } from "./duplicate-actions";
import type { DupPair } from "./duplicates";
import { TypeBadge } from "./mention-textarea";

type Act = { notDup: typeof markNotDuplicate; related: typeof markRelated };
const quiet = "min-h-9 rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-surface-2";

/**
 * Likely duplicate pairs (T-01.09.01). Each one can be merged, marked "Not duplicates", or marked
 * "Related" with a connection from a fixed list (Carter, Dec 2 and Dec 3 review #105),
 * so the list empties out as the DM works through it.
 */
export function DuplicateList({ worldId, pairs, custom = [], act = { notDup: markNotDuplicate, related: markRelated } }: { worldId: string; pairs: DupPair[]; custom?: string[]; act?: Act }) {
  const [gone, setGone] = useState<Record<string, string>>({});
  // Connections added on this page join the list for the other pairs straight away.
  const [added, setAdded] = useState<string[]>([]);
  const own = [...custom, ...added.filter((a) => !custom.some((c) => c.toLowerCase() === a.toLowerCase()))];
  const left = pairs.filter((p) => !gone[`${p.a.id}-${p.b.id}`]);
  const done = Object.values(gone);
  if (!left.length)
    return (
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">No likely duplicates. Nice and tidy.</p>
        {done.length > 0 && <p role="status" className="text-sm">{done.at(-1)}</p>}
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      {done.length > 0 && (
        <p role="status" className="text-sm text-muted">
          {done.at(-1)}
        </p>
      )}
      <ul className="flex flex-col gap-2" aria-label="Duplicate pairs">
        {left.map((p) => (
          <Pair
            key={`${p.a.id}-${p.b.id}`}
            worldId={worldId}
            p={p}
            act={act}
            own={own}
            onAdd={(l) => setAdded((a) => (a.includes(l) ? a : [...a, l]))}
            onDone={(msg) => setGone((g) => ({ ...g, [`${p.a.id}-${p.b.id}`]: msg }))} />
        ))}
      </ul>
    </div>
  );
}

const NEW = "__new";

function Pair({ worldId, p, act, own, onAdd, onDone }: { worldId: string; p: DupPair; act: Act; own: string[]; onAdd: (label: string) => void; onDone: (msg: string) => void }) {
  const [relating, setRelating] = useState(false);
  const [pick, setPick] = useState("");
  const [fresh, setFresh] = useState("");
  const adding = pick === NEW;
  const label = (adding ? fresh : pick).trim();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const run = (f: () => Promise<unknown>, msg: string) =>
    start(async () => {
      setError("");
      try {
        await f();
        onDone(msg);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save that.");
      }
    });
  const href = (id: string) => `/w/${worldId}/lore/${id}`;
  const names = `${p.a.name} and ${p.b.name}`;
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 basis-full flex-col gap-1 text-sm sm:basis-0 sm:flex-1">
          {[p.a, p.b].map((e) => (
            <Link key={e.id} href={href(e.id)} className="flex min-w-0 items-center gap-2 hover:underline">
              <TypeBadge type={e.type} />
              <span className="truncate">{e.name}</span>
            </Link>
          ))}
        </div>
        <span className="text-xs text-muted">{p.why}</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => run(() => act.notDup({ worldId, aId: p.a.id, bId: p.b.id }), `${names} marked as different.`)} className={quiet}>
            Not duplicates
          </button>
          <button type="button" disabled={busy} aria-expanded={relating} onClick={() => setRelating((r) => !r)} className={quiet}>
            Related…
          </button>
          <Link href={`/w/${worldId}/lore/merge/${p.a.id}/${p.b.id}`} className={quiet}>
            Merge…
          </Link>
        </div>
      </div>
      {relating && (
        <form
          className="flex flex-col gap-2 border-t border-border pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!label) return setError(adding ? "Type the new connection." : "Pick how they connect.");
            run(async () => {
              await act.related({ worldId, aId: p.a.id, bId: p.b.id, label });
              if (adding) onAdd(label);
            }, `${names} linked in Relationships: ${p.a.name} ${label} ${p.b.name}.`);
          }}
        >
          <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
            <span className="shrink-0 font-medium">{p.a.name}</span>
            <select aria-label={`How ${p.a.name} connects to ${p.b.name}`} value={pick} onChange={(e) => setPick(e.target.value)} className={`${input} sm:flex-1`}>
              <option value="" disabled>
                How they connect…
              </option>
              <optgroup label="Standard">
                {CONNECTIONS.map((c) => (
                  <option key={c.label} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
              {own.length > 0 && (
                <optgroup label="Added in this world">
                  {own.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </optgroup>
              )}
              <option value={NEW}>+ Add a new one…</option>
            </select>
            <span aria-hidden="true" className="shrink-0 font-medium">
              {p.b.name}
            </span>
          </div>
          {adding && (
            <label className="flex flex-col gap-1 text-sm">
              <span>New connection (it joins the list for next time)</span>
              <input autoFocus value={fresh} onChange={(e) => setFresh(e.target.value)} maxLength={120} placeholder="e.g. guards the entrance to" className={input} />
            </label>
          )}
          <div>
            <button disabled={busy} className="min-h-9 rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:opacity-90">
              Save as related
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </li>
  );
}

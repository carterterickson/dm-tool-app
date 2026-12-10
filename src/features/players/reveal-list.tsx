"use client";

import { useState, type ReactNode } from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { filterReveal, type RevealRow as Row } from "./reveal-filter";
import { TIER_LABEL } from "./wiki";

const select = "min-h-11 shrink-0 rounded-md border border-border bg-surface px-2 text-base text-text sm:text-sm sm:min-h-9";

/**
 * "What players can see": a short scrolling box with search and a level filter,
 * so a big world doesn't push the rest of the Players page far down (note on #202).
 */
export function RevealList({ rows, hidden, action }: { rows: Row[]; hidden: ReactNode; action: (form: FormData) => void | Promise<void> }) {
  const [q, setQ] = useState("");
  const [tier, setTier] = useState("");
  const shown = filterReveal(rows, q, tier);
  const count = (t: string) => rows.filter((r) => r.tier === t).length;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Search pages"
          placeholder="Search by name or type"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={input.replace("w-full", "min-w-0 flex-1 basis-48")}
        />
        <select aria-label="Show pages players see as" value={tier} onChange={(e) => setTier(e.target.value)} className={select}>
          <option value="">All levels ({rows.length})</option>
          {Object.entries(TIER_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v} ({count(k)})
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-muted" aria-live="polite">
        Showing {shown.length} of {rows.length}
      </p>
      <div className="max-h-80 overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface" data-testid="reveal-scroll">
        {shown.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted">No pages match. Clear the search or pick All levels.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {shown.map((e) => (
              <li key={e.id}>
                <form action={action} className="flex items-center gap-2 px-3 py-1.5">
                  {hidden}
                  <input type="hidden" name="entityId" value={e.id} />
                  <TypeBadge type={e.type} />
                  <span className="min-w-0 flex-1 truncate text-sm">{e.name}</span>
                  <select name="tier" defaultValue={e.tier} aria-label={`What players see of ${e.name}`} className={`${select} w-32`}>
                    {Object.entries(TIER_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button className={`${buttonQuiet} min-h-9 px-3`}>Set</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useTransition } from "react";
import { DM_STATUS_LABEL, kindLabel, STATUS_LABEL, type ModelStatus } from "./catalog";
import { moveModelRequest } from "./actions";
import type { ModelRequest } from "./data";

const GROUPS: { title: string; statuses: ModelStatus[]; empty?: string }[] = [
  { title: "Waiting for you", statuses: ["waiting"], empty: "Nothing waiting. Players' requests land here." },
  { title: "Build list", statuses: ["approved", "building"], empty: "Approve a request and it joins the build list, in order." },
  { title: "Changes asked", statuses: ["changes"] },
  { title: "Done", statuses: ["done"] },
  { title: "Not this time", statuses: ["declined"] },
];

const tone: Record<ModelStatus, string> = {
  waiting: "bg-warn/15 text-warn",
  changes: "bg-surface-2 text-muted",
  approved: "bg-accent-soft text-accent",
  building: "bg-accent text-accent-text",
  done: "bg-good/15 text-good",
  declined: "bg-surface-2 text-muted",
};

export function StatusChip({ status, dm = false }: { status: ModelStatus; dm?: boolean }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold ${tone[status]}`}>{(dm ? DM_STATUS_LABEL : STATUS_LABEL)[status]}</span>;
}

/** The DM's 3D models tab: waiting first, then the build list in order, then the rest. */
export function ModelQueue({ worldId, rows }: { worldId: string; rows: ModelRequest[] }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-6">
      {GROUPS.map((g) => {
        const list = rows.filter((r) => g.statuses.includes(r.status));
        if (!list.length && !g.empty) return null;
        const ordered = g.title === "Build list";
        return (
          <section key={g.title} aria-labelledby={`g-${g.statuses[0]}`} className="flex flex-col gap-2">
            <h2 id={`g-${g.statuses[0]}`} className="text-base font-semibold">
              {g.title} <span className="font-normal text-muted">{list.length || ""}</span>
            </h2>
            {!list.length ? (
              <p className="text-sm text-muted">{g.empty}</p>
            ) : (
              <ol className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
                {list.map((r, i) => (
                  <li key={r.id} className="flex items-center gap-3 border-t border-border px-3 py-2 first:border-t-0">
                    {ordered && <span className="w-5 shrink-0 text-right text-sm text-muted tabular-nums">{i + 1}</span>}
                    {r.renderUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- signed URL
                      <img src={r.renderUrl} alt="" className="size-10 shrink-0 rounded object-cover" />
                    ) : (
                      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded bg-surface-2 text-muted">
                        ◇
                      </span>
                    )}
                    <Link href={`/w/${worldId}/assets/models/${r.id}`} className="flex min-w-0 flex-1 flex-col hover:underline">
                      <span className="truncate font-medium">{r.name}</span>
                      <span className="truncate text-xs text-muted">
                        {kindLabel(r.kind)} · {r.campaign_id ? r.author_name : "You"}
                      </span>
                    </Link>
                    <StatusChip status={r.status} dm />
                    {ordered && (
                      <span className="flex shrink-0 gap-1">
                        <button type="button" disabled={pending || i === 0} aria-label={`Move ${r.name} up`} onClick={() => start(() => moveModelRequest({ id: r.id, dir: -1 }))} className="min-h-11 min-w-9 rounded-md border border-border text-sm disabled:opacity-40 sm:min-h-8">
                          ↑
                        </button>
                        <button type="button" disabled={pending || i === list.length - 1} aria-label={`Move ${r.name} down`} onClick={() => start(() => moveModelRequest({ id: r.id, dir: 1 }))} className="min-h-11 min-w-9 rounded-md border border-border text-sm disabled:opacity-40 sm:min-h-8">
                          ↓
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}

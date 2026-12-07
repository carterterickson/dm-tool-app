import Link from "next/link";
import { kindLabel } from "./catalog";
import type { ModelRequest } from "./data";
import { StatusChip } from "./queue";

/** A player's own requests and where each stands, with the DM's note. */
export function MyRequests({ campaignId, rows }: { campaignId: string; rows: ModelRequest[] }) {
  if (!rows.length) return <p className="text-sm text-muted">No requests yet. Pick something above to ask for its 3D model.</p>;
  return (
    <ul className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
      {rows.map((r) => (
        <li key={r.id} className="border-t border-border first:border-t-0">
          <Link href={`/play/${campaignId}/models/${r.id}`} className="flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-surface-2">
            {r.renderUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed URL
              <img src={r.renderUrl} alt="" className="size-10 shrink-0 rounded object-cover" />
            ) : (
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded bg-surface-2 text-muted">
                ◇
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{r.name}</span>
              <span className="truncate text-xs text-muted">{r.dm_note ? `DM: ${r.dm_note}` : kindLabel(r.kind)}</span>
            </span>
            <StatusChip status={r.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

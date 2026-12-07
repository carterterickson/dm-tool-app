import Link from "next/link";
import { button, buttonQuiet } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import { decidePlayerEntry } from "./player-actions";

export type PlayerEntry = {
  id: string;
  campaignId: string;
  campaignName: string;
  author: string;
  kind: "new" | "addition";
  type: string;
  name: string;
  /** For an addition: the page it adds to. */
  target?: string;
  body: string;
  changes: boolean;
};

/**
 * "From your players" (pick A, Dec 7): new wiki entries and additions players sent, on top of the
 * Inbox. Add to wiki approves it as written (the page is tagged player-authored); Reply opens the
 * campaign's Approvals, where the comment thread lives; Not now declines it, and the player sees that.
 */
export function FromPlayers({ worldId, entries, preview = false }: { worldId: string; entries: PlayerEntry[]; preview?: boolean }) {
  if (!entries.length) return null;
  return (
    <section aria-labelledby="players-h" className="flex flex-col gap-2 rounded-xl border-2 border-accent bg-surface p-3" data-testid="from-players">
      <h2 id="players-h" className="font-semibold">
        From your players ({entries.length})
      </h2>
      <ul className="flex flex-col divide-y divide-border">
        {entries.map((e) => (
          <li key={e.id} className="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0">
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-medium">{e.kind === "new" ? e.name : `Add to ${e.target ?? "a page"}`}</span>
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
                {e.kind === "new" ? typeDef(e.type).label : "Addition"} · {e.author || "A player"}
              </span>
              {e.changes && <span className="text-xs text-warn">You asked for changes</span>}
            </p>
            <p className="line-clamp-3 text-sm whitespace-pre-line text-muted">{e.body}</p>
            <p className="text-xs text-muted">{e.campaignName}</p>
            <div className="flex flex-wrap gap-2">
              <form action={preview ? undefined : decidePlayerEntry}>
                <input type="hidden" name="worldId" value={worldId} />
                <input type="hidden" name="campaignId" value={e.campaignId} />
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="verdict" value="approved" />
                <button className={`${button} min-h-9`}>Add to wiki</button>
              </form>
              <Link href={`/w/${worldId}/c/${e.campaignId}/approvals#p-${e.id}`} className={`${buttonQuiet} min-h-9`}>
                Reply
              </Link>
              <form action={preview ? undefined : decidePlayerEntry}>
                <input type="hidden" name="worldId" value={worldId} />
                <input type="hidden" name="campaignId" value={e.campaignId} />
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="verdict" value="rejected" />
                <button className={`${buttonQuiet} min-h-9`}>Not now</button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

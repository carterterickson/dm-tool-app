import Link from "next/link";
import { setPlayersKnow } from "./actions";

/**
 * Per-page "Players know this" switch (Stage 9, Q27). On = the page shows in this campaign's player
 * wiki; off = hidden there. A form button, so it works without scripts.
 */
export function PlayersKnow({
  worldId,
  entityId,
  campaign,
  on,
  others = [],
  preview = false,
}: {
  worldId: string;
  entityId: string;
  campaign: { id: string; name: string };
  on: boolean;
  /** Other live campaigns, to switch which one the switch speaks for. */
  others?: { id: string; name: string; href: string }[];
  preview?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-surface px-3 py-2" data-testid="players-know">
      <form action={preview ? undefined : setPlayersKnow}>
        <input type="hidden" name="worldId" value={worldId} />
        <input type="hidden" name="campaignId" value={campaign.id} />
        <input type="hidden" name="entityId" value={entityId} />
        <input type="hidden" name="on" value={on ? "false" : "true"} />
        <button role="switch" aria-checked={on} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold sm:min-h-9">
          <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${on ? "border-accent bg-accent" : "border-border bg-surface-2"}`}>
            <span className={`absolute top-0.5 size-3.5 rounded-full transition-all ${on ? "left-[1.15rem] bg-accent-text" : "left-0.5 bg-muted"}`} />
          </span>
          Players know this
        </button>
      </form>
      <span className="text-sm text-muted">
        {on ? "Shows in the players' wiki" : "Hidden from the players' wiki"} for <strong className="font-medium text-text">{campaign.name}</strong>. DM notes stay hidden either way.
      </span>
      {others.length > 0 && (
        <span className="flex flex-wrap gap-2 text-sm">
          {others.map((o) => (
            <Link key={o.id} href={o.href} className="text-accent hover:underline">
              Set for {o.name}
            </Link>
          ))}
        </span>
      )}
    </div>
  );
}

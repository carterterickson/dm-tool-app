import Link from "next/link";
import { buttonQuiet, input } from "@/components/ui/styles";
import { SCOPES, wikiHref, type Scope } from "./scope";

type Campaign = { id: string; name: string };

/**
 * The Wiki's top bar (Stage 9, Q26): which shelf of knowledge (this campaign, this world, or
 * everything including your books), a search box, and "View as players". Plain links and a GET
 * form, so it works before any script loads.
 */
export function WikiBar({
  base,
  scope,
  q,
  campaign,
  campaigns,
  asPlayers,
  keep = {},
}: {
  base: string;
  scope: Scope;
  q: string;
  campaign: Campaign | null;
  campaigns: Campaign[];
  asPlayers: boolean;
  /** Filters to keep when the scope changes (type, tag, shelf). */
  keep?: Record<string, string | undefined>;
}) {
  const c = campaign?.id;
  const link = (p: Record<string, string | undefined>) => wikiHref(base, { scope: scope === "world" ? undefined : scope, campaign: c, q: q || undefined, ...keep, ...p });
  return (
    <div className="flex flex-col gap-3" data-testid="wiki-bar">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {asPlayers ? (
          <p className="text-sm text-muted">Players only ever see their campaign&apos;s wiki.</p>
        ) : (
          <nav aria-label="Wiki scope" className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-2 p-1 sm:inline-grid sm:w-auto">
            {SCOPES.map((s) => {
              const off = s.key === "campaign" && !campaign;
              const on = s.key === scope;
              return off ? (
                <span key={s.key} aria-disabled title="Start or pick a campaign first" className="grid min-h-11 place-items-center rounded-md px-3 text-sm font-semibold text-muted opacity-60 sm:min-h-9">
                  {s.label}
                </span>
              ) : (
                <Link
                  key={s.key}
                  href={link({ scope: s.key === "world" ? undefined : s.key })}
                  aria-current={on ? "page" : undefined}
                  className={`grid min-h-11 place-items-center rounded-md px-3 text-center text-sm font-semibold whitespace-nowrap sm:min-h-9 ${on ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"}`}
                >
                  {s.label}
                </Link>
              );
            })}
          </nav>
        )}
        {campaign && (
          <Link
            href={link({ as: asPlayers ? undefined : "players", scope: undefined })}
            role="switch"
            aria-checked={asPlayers}
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-md px-1 text-sm font-semibold sm:min-h-9 sm:self-auto"
          >
            <span aria-hidden className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${asPlayers ? "border-accent bg-accent" : "border-border bg-surface-2"}`}>
              <span className={`absolute top-0.5 size-3.5 rounded-full transition-all ${asPlayers ? "left-[1.15rem] bg-accent-text" : "left-0.5 bg-muted"}`} />
            </span>
            View as players
          </Link>
        )}
      </div>
      {campaigns.length > 1 && (scope === "campaign" || asPlayers) && (
        <form action={base} className="flex flex-wrap items-center gap-2 text-sm">
          {Object.entries({ scope: asPlayers ? undefined : scope, as: asPlayers ? "players" : undefined, q: q || undefined }).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          <label htmlFor="wiki-campaign" className="text-muted">
            Campaign
          </label>
          <select id="wiki-campaign" name="campaign" defaultValue={c} className="min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm">
            {campaigns.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button className={`${buttonQuiet} min-h-9`}>Show</button>
        </form>
      )}
      <form action={base} role="search" aria-label="Search the wiki" className="flex gap-2">
        {Object.entries({ scope: scope === "world" || asPlayers ? undefined : scope, campaign: c, as: asPlayers ? "players" : undefined }).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <label htmlFor="wiki-q" className="sr-only">
          Search
        </label>
        <input
          id="wiki-q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder={scope === "everything" && !asPlayers ? "Search your world, books and the SRD…" : asPlayers ? "Search what the players know…" : "Search the wiki…"}
          className={input}
        />
        <button className={buttonQuiet}>Search</button>
      </form>
    </div>
  );
}

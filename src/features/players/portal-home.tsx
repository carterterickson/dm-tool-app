import Link from "next/link";
import type { ReactNode } from "react";
import { button, select, textarea } from "@/components/ui/styles";
import { EntityTile } from "@/features/lore/type-tone";
import { recapSummary, shortDate } from "@/features/memory/remember";
import type { WikiRow } from "@/lib/supabase/types-players";
import type { SheetView } from "./data";
import { whoAndWhere } from "./portal";
import { playHref, wikiHref } from "./wiki";
import { WikiSearch } from "./wiki-search";

type Action = (form: FormData) => void | Promise<void>;
type Note = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  privacy: string;
  created_at: string;
};

const box =
  "flex flex-col gap-2 rounded-lg border border-border bg-surface p-4";
const more =
  "text-sm text-muted underline-offset-2 hover:text-text hover:underline";

function Stat({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <span className="flex min-w-14 flex-col items-center rounded-md bg-surface-2 px-2.5 py-1">
      <span className="text-[10px] font-medium tracking-wide text-muted uppercase">
        {label}
      </span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  );
}

/**
 * Character hero (Verdigris portal B, Carter Dec 2): the full character picture across the top,
 * the face as a small square on its edge, then the numbers you look up most.
 */
function CharacterCard({
  campaignId,
  sheet,
  cover,
  dmPick,
}: {
  /** The DM (not previewing) has no character: offer each player's view instead. */
  dmPick?: ReactNode;
  campaignId: string;
  sheet: SheetView | null;
  /** A map the DM shared, shown across the top until the player adds their own picture (Carter's pick B, Dec 7). */
  cover?: { src: string; name: string } | null;
}) {
  if (!sheet && dmPick) return <>{dmPick}</>;
  if (!sheet)
    return (
      <section aria-label="Your character" className={box}>
        <h2 className="eyebrow">Your character</h2>
        <p className="text-sm text-muted">
          Your DM hasn&apos;t linked a character to you yet. Ask them to pick
          you on their Players page.
        </p>
      </section>
    );
  const s = sheet.stats;
  const line = [
    s.species,
    s.class && `${s.class}${s.level ? ` ${s.level}` : ""}`,
  ]
    .filter(Boolean)
    .join(" ");
  const art = s.art_url || sheet.portrait_url;
  return (
    <section
      aria-label="Your character"
      className="overflow-hidden rounded-lg border border-border bg-surface"
    >
      {art || cover ? (
        <div className="relative h-44 bg-surface-2 sm:h-60 xl:h-72">
          {art ? (
            // eslint-disable-next-line @next/next/no-img-element -- player-supplied picture URL
            <img
              src={art}
              alt={`${sheet.name}, full picture`}
              className="absolute inset-0 size-full object-cover object-[center_20%]"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- signed map URL from Storage
            <img
              src={cover!.src}
              alt={`${cover!.name}, a map your DM shared`}
              className="absolute inset-0 size-full object-cover object-center"
            />
          )}
          {!s.art_url && (
            <Link
              href={playHref(campaignId, "/character")}
              className="absolute top-3 right-3 rounded-full bg-surface/90 px-3 py-1 text-xs font-medium hover:underline"
            >
              Add a full character picture
            </Link>
          )}
        </div>
      ) : null}
      <div className="flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-end">
        <div className={`relative z-10 shrink-0 self-start rounded-lg bg-surface p-1 shadow-sm ${art || cover ? "-mt-10" : "mt-4"}`}>
          {sheet.portrait_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- player-supplied portrait URL
            <img
              src={sheet.portrait_url}
              alt={`${sheet.name}, face`}
              className="size-20 rounded-md object-cover"
            />
          ) : (
            <EntityTile
              type="pc"
              name={sheet.name}
              className="size-20! text-3xl!"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:pt-3">
          <div>
            <p className="eyebrow">Your character</p>
            <h2 className="text-xl font-semibold tracking-tight">
              {sheet.name}
            </h2>
            {(line || sheet.summary) && (
              <p className="text-sm text-muted">{line || sheet.summary}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Stat label="AC" value={s.ac} />
            <Stat label="HP" value={s.hp_max} />
            <Stat label="Passive" value={s.passive} />
            <Stat label="Speed" value={s.speed} />
            <Stat label="Init" value={s.init && /^\d+$/.test(s.init) ? `+${s.init}` : s.init} />
          </div>
        </div>
        <div className="flex shrink-0 gap-2 sm:flex-col">
          <Link
            href={playHref(campaignId, "/character")}
            className={`${button} min-h-9`}
          >
            Full sheet
          </Link>
          <Link
            href={playHref(campaignId, "/aids")}
            className="inline-flex min-h-9 items-center justify-center rounded-md border border-border px-3 text-sm font-semibold hover:bg-surface-2"
          >
            My turn
          </Link>
          {!art && !cover && (
            <Link href={playHref(campaignId, "/character")} className={more}>
              Add a picture
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Player portal home (Verdigris A + B + C): character card, search over your own stuff and a
 * quick note on the left; the latest recaps and "who and where" in a side column.
 */
export function PortalHome({
  campaignId,
  me,
  sheet,
  rows,
  recaps,
  notes,
  currentPlaceId,
  saveNote,
  nudges,
  sections,
  cover,
  dmPick,
}: {
  campaignId: string;
  me: string;
  sheet: SheetView | null;
  rows: WikiRow[];
  recaps: {
    number: number;
    title: string;
    playDate: string | null;
    recap: string;
  }[];
  notes: Note[];
  currentPlaceId: string | null;
  saveNote: Action;
  /** A shared map to fill the picture box until the player adds one. */
  cover?: { src: string; name: string } | null;
  /** For the DM outside a preview: shown in place of the character card. */
  dmPick?: ReactNode;
  /** "Just for you" messages from the DM, shown first. */
  nudges?: ReactNode;
  /** Learned since, quest log and discoveries. */
  sections: ReactNode;
}) {
  const mine = notes.filter((n) => n.user_id === me);
  const { here, people, places } = whoAndWhere(rows, currentPlaceId);
  const latest = recaps.slice(0, 3);
  return (
    // Phone order: character and search, then recaps and who-and-where, then notes and the rest.
    // Laptop: the side column spans both rows on the right.
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
      <h1 className="sr-only">Home</h1>
      <div className="flex min-w-0 flex-col gap-5 lg:col-start-1">
        {nudges}
        <CharacterCard campaignId={campaignId} sheet={sheet} cover={cover} dmPick={dmPick} />

        <section aria-labelledby="search-h" className="flex flex-col gap-2">
          <h2 id="search-h" className="eyebrow">
            Search your stuff
          </h2>
          <WikiSearch
            campaignId={campaignId}
            rows={rows.map((r) => ({
              id: r.id,
              name: r.name,
              type: r.type,
              summary: r.summary,
              aliases: r.aliases,
            }))}
            notes={mine.map((n) => ({
              id: n.id,
              title: n.title,
              body: n.body,
            }))}
          />
        </section>
      </div>
      <aside
        className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-28 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start"
        aria-label="Recaps and the world"
      >
        <section aria-labelledby="recaps-h" className={box}>
          <div className="flex items-baseline justify-between">
            <h2 id="recaps-h" className="eyebrow">
              Recaps
            </h2>
            <Link href={playHref(campaignId, "/recaps")} className={more}>
              See all
            </Link>
          </div>
          {latest.length === 0 && (
            <p className="text-sm text-muted">
              No recaps yet. Your DM shares one after each session.
            </p>
          )}
          <ol className="flex flex-col divide-y divide-border">
            {latest.map((r, i) => {
              const sum = recapSummary(r.recap);
              return (
                <li
                  key={r.number}
                  className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0"
                >
                  <span className="eyebrow">
                    Session {r.number}
                    {r.playDate && ` · ${shortDate(r.playDate)}`}
                  </span>
                  <Link
                    href={`${playHref(campaignId, "/recaps")}#s${r.number}`}
                    className="font-semibold hover:underline"
                  >
                    {r.title || `Session ${r.number}`}
                  </Link>
                  {sum && (
                    <p
                      className={`text-sm text-muted ${i === 0 ? "line-clamp-4" : "line-clamp-2"}`}
                    >
                      {sum}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        <section aria-labelledby="who-h" className={box}>
          <div className="flex items-baseline justify-between">
            <h2 id="who-h" className="eyebrow">
              Who and where
            </h2>
            <Link href={playHref(campaignId, "/wiki")} className={more}>
              Wiki
            </Link>
          </div>
          {here && (
            <Link
              href={wikiHref(campaignId, here.id)}
              className="flex items-center gap-3 rounded-md border border-accent/50 bg-accent-soft/50 p-2 hover:bg-accent-soft"
            >
              <EntityTile type={here.type} name={here.name} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted">
                  The party is at
                </span>
                <span className="block truncate font-semibold">
                  {here.name}
                </span>
              </span>
            </Link>
          )}
          {people.length + places.length === 0 && !here && (
            <p className="text-sm text-muted">
              People and places you meet show up here.
            </p>
          )}
          <ul className="flex flex-col">
            {[...people, ...places].map((r) => (
              <li key={r.id}>
                <Link
                  href={wikiHref(campaignId, r.id)}
                  className="flex items-center gap-3 rounded-md p-1.5 hover:bg-surface-2"
                >
                  <EntityTile type={r.type} name={r.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {r.name}
                    </span>
                    {r.summary && (
                      <span className="block truncate text-xs text-muted">
                        {r.summary}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </aside>
      <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-2">
        <section aria-labelledby="note-h" className={box}>
          <div className="flex items-baseline justify-between">
            <h2 id="note-h" className="eyebrow">
              Quick note
            </h2>
            <Link href={playHref(campaignId, "/journal")} className={more}>
              All notes ({mine.length})
            </Link>
          </div>
          <form action={saveNote} className="flex flex-col gap-2">
            <input type="hidden" name="campaignId" value={campaignId} />
            <label className="sr-only" htmlFor="quick-note">
              Note
            </label>
            <textarea
              id="quick-note"
              name="body"
              rows={2}
              required
              maxLength={50000}
              placeholder="Ask Brann about the sigil…"
              className={textarea}
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <label className="sr-only" htmlFor="quick-privacy">
                Who can read it
              </label>
              <select
                id="quick-privacy"
                name="privacy"
                defaultValue="private"
                className={select.replace("w-full", "w-auto")}
              >
                <option value="private">Only me</option>
                <option value="dm">Me and the DM</option>
                <option value="party">The whole party</option>
              </select>
              <button className={`${button} min-h-9`}>Save note</button>
            </div>
          </form>
          {mine.length > 0 && (
            <ul className="flex flex-col divide-y divide-border border-t border-border text-sm">
              {mine.slice(0, 3).map((n) => (
                <li key={n.id} className="flex gap-2 py-1.5">
                  {n.title && (
                    <span className="shrink-0 font-medium">{n.title}</span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-muted">
                    {n.body}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {sections}
      </div>
    </div>
  );
}

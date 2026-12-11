import Link from "next/link";
import type { ReactNode } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import { FilterSelect } from "@/components/ui/filter-select";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { BannerFigure } from "@/features/lore/banner-image";
import {
  EntityTile,
  ToneGlyph,
  toneArtStyle,
  typeTone,
} from "@/features/lore/type-tone";
import {
  FavoriteButton,
  QuickLore,
  TrackView,
} from "@/features/lore/recent-client";
import { LoreGrid } from "@/features/lore/lore-grid";
import { LORE_SHELVES } from "@/features/lore/shelves";
import { tagClass } from "@/features/lore/tags";
import { tagGroups } from "@/components/ui/filter-groups";
import { typeDef } from "@/features/lore/registry";
import { Markdown } from "@/lib/markdown";
import { readNudge } from "@/features/cockpit/run-blocks";
import type { JournalPrivacy, RosterRow } from "@/lib/supabase/types-players";
import {
  GLOSSARY,
  SAVE_ABILITIES,
  parseSaves,
  SAVE_NOTES_MAX,
  roleplayCard,
  slotLine,
  turnCard,
} from "./aids";
import { RulesWords, TurnBoard } from "./turn-board";
import { simpleSpells } from "./turn-math";
import { derive, findSpecies, readSheet, signed } from "./sheet5e/derive";
import { turn5e, turnSpells } from "./sheet5e/turn5e";
import type { Sheet5e, SpellDetail } from "./sheet5e/types";
import { Sheet5eForm } from "./sheet5e/sheet-form";
import { initialSheet } from "./sheet5e/initial";
import { SheetView as Sheet5eView, type QuickNote } from "./sheet5e/sheet-view";

type WikiRowLite = { id: string; name: string; type: string; summary: string; aliases: string[] };
import type { SheetView } from "./data";
import { JournalList } from "./journal-list";
import { WikiSearch } from "./wiki-search";
import {
  bodyText,
  discoveries,
  fieldsOf,
  groupByType,
  hideUnknownMentions,
  playHref,
  playerResolver,
  playSeenKey,
  questLog,
  recentlyLearned,
  wikiHref,
  type WikiRow,
} from "./wiki";

type Action = (form: FormData) => void | Promise<void>;
const h2 = "text-base font-semibold";
const small = "text-sm text-muted";

// ---- Home ------------------------------------------------------------------------------

export function PlayerHome({
  campaignId,
  rows,
  since,
  nudges,
  lastSession,
  markSeen,
  recap,
  only,
}: {
  campaignId: string;
  rows: WikiRow[];
  since: string | null;
  nudges: {
    id: string;
    text: string;
    created_at: string;
    seen_at: string | null;
  }[];
  lastSession: { number: number; title: string } | null;
  markSeen?: Action;
  /** "Previously on" card, shown right under the DM's nudges. */
  recap?: ReactNode;
  /** Render just the DM's nudges, or everything but them (the portal home splits them). */
  only?: "nudges" | "rest";
}) {
  const learned = recentlyLearned(rows, since);
  const quests = questLog(rows);
  const found = discoveries(rows);
  const unseen = nudges.filter((n) => !n.seen_at);
  return (
    <>
      {only !== "rest" && unseen.length > 0 && (
        <section
          aria-label="From your DM"
          className="flex flex-col gap-2 rounded-lg border border-dm-only-line bg-dm-only-soft p-4"
        >
          <h2 className={`${h2} text-dm-only`}>Just for you</h2>
          <ul className="flex flex-col gap-2">
            {unseen.map((n) => {
              const shown = readNudge(n.text);
              return (
                <li key={n.id} className="text-base">
                  {shown.text}
                  {shown.entityId && (
                    <>
                      {" "}
                      <Link
                        href={`/play/${campaignId}/wiki/${shown.entityId}`}
                        className="font-semibold underline"
                      >
                        Read it
                      </Link>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {markSeen && (
            <form action={markSeen}>
              <input type="hidden" name="campaignId" value={campaignId} />
              <button className={`${buttonQuiet} min-h-9`}>Got it</button>
            </form>
          )}
        </section>
      )}

      {only !== "nudges" && (
        <>
          {recap}

          <section
            aria-label="Recently learned"
            className="flex flex-col gap-2"
          >
            <h2 className={h2}>
              {lastSession
                ? `Learned since session ${lastSession.number}`
                : "What you know so far"}
            </h2>
            {learned.length === 0 ? (
              <p className={small}>
                Nothing new yet. New reveals show up here after each session.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
                {learned.slice(0, 12).map(({ row, kind }) => (
                  <li key={row.id}>
                    <Link
                      href={wikiHref(campaignId, row.id)}
                      className="flex min-h-11 items-center gap-2 px-3 py-2 hover:bg-surface-2"
                    >
                      <TypeBadge type={row.type} />
                      <span className="min-w-0 flex-1 truncate">
                        {row.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${kind === "new" ? "bg-accent-soft font-medium" : "text-muted"}`}
                      >
                        {kind === "new" ? "New" : "Updated"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Quest log" className="flex flex-col gap-2">
            <h2 className={h2}>Quest log</h2>
            {quests.length === 0 ? (
              <p className={small}>No quests yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {quests.map((q) => (
                  <li
                    key={q.id}
                    className={`${card} flex items-start gap-3 py-3`}
                  >
                    <span
                      className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${q.status === "resolved" ? "bg-good" : q.status === "hot" ? "bg-bad" : "bg-warn"}`}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={wikiHref(campaignId, q.id)}
                        className={`font-medium hover:underline ${q.status === "resolved" ? "text-muted line-through" : ""}`}
                      >
                        {q.name}
                      </Link>
                      {q.summary && !sameText(q.summary, q.name) && (
                        <p className={small}>{q.summary}</p>
                      )}
                    </div>
                    <span className="text-xs text-muted">
                      {QUEST_STATUS[q.status] ?? (q.status || "Open")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {found.length > 0 && (
            <section aria-label="Discoveries" className="flex flex-col gap-2">
              <h2 className={h2}>Discoveries</h2>
              <ul className="flex flex-col gap-1">
                {found.map((f) => (
                  <li key={f.id}>
                    <Link
                      href={wikiHref(campaignId, f.id)}
                      className="hover:underline"
                    >
                      {f.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

// ---- Wiki ------------------------------------------------------------------------------

export function WikiIndex({
  campaignId,
  rows,
  only = "",
  tag = "",
}: {
  campaignId: string;
  rows: WikiRow[];
  /** "pc" for the party, a lore type, or "" for everything. */
  only?: string;
  /** A tag to narrow by, or "". */
  tag?: string;
}) {
  // The same shelf as the DM's wiki, minus story notes (threads, secrets, clues stay on Home).
  const listed = rows.filter(
    (r) => r.type === "pc" || groupByType([r]).length > 0,
  );
  const counts = new Map<string, number>();
  for (const r of listed) counts.set(r.type, (counts.get(r.type) ?? 0) + 1);
  const pick = counts.has(only) ? only : "";
  const tagCounts = new Map<string, number>();
  for (const r of listed)
    if (!pick || r.type === pick)
      for (const t of r.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
  const tags = [...tagCounts].sort((x, y) => x[0].localeCompare(y[0]));
  const pickTag = tagCounts.has(tag) ? tag : "";
  const base = playHref(campaignId, "/wiki");
  const href = (t?: string, g?: string) => {
    const p = new URLSearchParams();
    if (t) p.set("type", t);
    if (g) p.set("tag", g);
    const q = p.toString();
    return q ? `${base}?${q}` : base;
  };
  // Newest learned first, like the DM's newest edits.
  const shown = listed
    .filter(
      (r) =>
        (!pick || r.type === pick) && (!pickTag || r.tags.includes(pickTag)),
    )
    .sort((x, y) =>
      (y.revealed_at ?? y.updated_at).localeCompare(
        x.revealed_at ?? x.updated_at,
      ),
    );
  const shelves = LORE_SHELVES.map((g) => ({
    label: g.label,
    types: g.types.filter((t) => counts.has(t)),
  })).filter((g) => g.types.length);
  const loose = [...counts.keys()].filter(
    (t) => t !== "pc" && !LORE_SHELVES.some((g) => g.types.includes(t)),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
          {pick === "pc" ? "The party" : pick ? typeDef(pick).plural : "Wiki"}
          {pickTag && (
            <span
              className={`${tagClass(pickTag)} rounded-full px-2.5 py-0.5 text-base font-medium`}
            >
              #{pickTag}
            </span>
          )}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <Link href={playHref(campaignId, "/rules")} className={buttonQuiet}>
            Books and rules
          </Link>
          <Link href={playHref(campaignId, "/wiki/new")} className={button}>
            New entry
          </Link>
        </div>
      </div>
      <WikiSearch
        campaignId={campaignId}
        rows={listed.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          summary: r.summary,
          aliases: r.aliases,
        }))}
      />
      {!pick && !pickTag && (
        <QuickLore
          worldId={playSeenKey(campaignId)}
          linkBase={base}
          known={listed.map((r) => ({ id: r.id, name: r.name, type: r.type }))}
        />
      )}
      {listed.length > 0 && (
        <div
          role="search"
          aria-label="Filter the wiki"
          className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end"
        >
          <FilterSelect
            label="Type"
            className={tags.length ? "sm:w-64" : "col-span-2 sm:w-64"}
            value={pick}
            groups={[
              {
                options: [
                  {
                    value: "",
                    label: "All types",
                    count: listed.length,
                    href: href(undefined, pickTag),
                  },
                  ...(counts.has("pc")
                    ? [
                        {
                          value: "pc",
                          label: "The party",
                          count: counts.get("pc"),
                          href: href("pc", pickTag),
                        },
                      ]
                    : []),
                ],
              },
              ...shelves.map((g) => ({
                label: g.label,
                options: g.types.map((t) => ({
                  value: t,
                  label: typeDef(t).plural,
                  count: counts.get(t),
                  href: href(t, pickTag),
                })),
              })),
              ...(loose.length
                ? [
                    {
                      label: "Other",
                      options: loose.map((t) => ({
                        value: t,
                        label: typeDef(t).plural,
                        count: counts.get(t),
                        href: href(t, pickTag),
                      })),
                    },
                  ]
                : []),
            ]}
          />
          {tags.length > 0 && (
            <FilterSelect
              label="Tag"
              className="sm:w-56"
              value={pickTag}
              groups={[
                {
                  options: [{ value: "", label: "Any tag", href: href(pick) }],
                },
                ...tagGroups(tags).map((g) => ({
                  label: g.label,
                  options: g.tags.map(([t, n]) => ({
                    value: t,
                    label: `#${t}`,
                    count: n,
                    href: href(pick, t),
                  })),
                })),
              ]}
            />
          )}
          {(pick || pickTag) && (
            <Link
              href={base}
              className="col-span-2 self-center text-sm text-muted underline-offset-2 hover:underline sm:col-span-1 sm:self-end sm:pb-2"
            >
              Clear filters
            </Link>
          )}
        </div>
      )}
      {listed.length === 0 ? (
        <p className={small}>
          Your DM hasn&apos;t shared any lore yet. Know something they should
          add? Press New entry.
        </p>
      ) : (
        <LoreGrid
          key={shown.map((r) => r.id).join()}
          worldId={playSeenKey(campaignId)}
          linkBase={base}
          readOnly
          rows={shown.map((r) => ({
            id: r.id,
            name: r.name,
            type: r.type,
            summary:
              r.summary || (r.tier === "name" ? "You only know the name." : ""),
            tags: r.tags,
            status: r.type === "pc" ? "" : r.status,
          }))}
        />
      )}
    </div>
  );
}

const QUEST_STATUS: Record<string, string> = {
  open: "Open",
  hot: "Urgent",
  cooling: "Cooling off",
  resolved: "Done",
  dropped: "Dropped",
};
const sameText = (a: string, b: string) =>
  a
    .trim()
    .replace(/[.?!]+$/, "")
    .toLowerCase() ===
  b
    .trim()
    .replace(/[.?!]+$/, "")
    .toLowerCase();

const MENTION = /@\[[^\]\n]+\]\([0-9a-f-]{36}\)/;

/** Pulls every known entry an @-link points at, in order, once each. */
function mentionedIds(
  text: string,
  known: Set<string>,
  self: string,
): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/@\[[^\]\n]+\]\(([0-9a-f-]{36})\)/g)) {
    const id = m[1]!;
    if (id !== self && known.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

// Table-ready facts beside the title, like the DM's lore page.
const QUICK: Record<string, string[]> = { npc: ["pronounce", "voice", "like"] };
const panel =
  "flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:p-5";
const panelTitle = "text-base font-semibold";

/**
 * A player's wiki entry (Dec 7 facelift, Carter's pick A: "match your DM page"): picture banner with
 * the name card over it, the story and connections on the left, "At the table" and "At a glance" on
 * the right. Only what the player may know reaches this component (player_wiki, player_portraits).
 */
export function WikiEntity({
  campaignId,
  row,
  rows,
  portrait = null,
  actions,
}: {
  campaignId: string;
  row: WikiRow;
  rows: WikiRow[];
  /** Signed portrait URL (and the DM's framing) when the player may see this entry's look. */
  portrait?: { url: string; focusY: number | null } | null;
  /** Extra buttons in the name card, e.g. "Ask for a 3D model". */
  actions?: ReactNode;
}) {
  const def = typeDef(row.type);
  const known = new Set(rows.map((r) => r.id));
  const resolve = playerResolver(campaignId, rows);
  const fields = fieldsOf(row.fields);
  // The DM's own bookkeeping on party pages (their label for the player, attendance) isn't for players.
  const isPc = row.type === "pc";
  const shown = def.fields.filter(
    (f) => !f.dm && fields[f.key] && !(isPc && f.key === "player"),
  );
  const md = hideUnknownMentions(bodyText(row.body), known);
  const parent = row.parent_id
    ? rows.find((r) => r.id === row.parent_id)
    : undefined;
  const children = rows.filter((r) => r.parent_id === row.id);
  const quickKeys = (QUICK[row.type] ?? []).filter((k) => fields[k]);
  const glance = shown.filter((f) => !quickKeys.includes(f.key));
  // Connections: entries this page links to, then entries whose pages link here.
  const out = mentionedIds(
    [md, ...shown.map((f) => fields[f.key])].join("\n"),
    known,
    row.id,
  );
  const linkedFrom = rows.filter(
    (r) =>
      r.id !== row.id &&
      !out.includes(r.id) &&
      JSON.stringify([r.body, r.fields]).includes(`(${row.id})`),
  );
  const connections = [
    ...out.map((id) => rows.find((r) => r.id === id)!),
    ...linkedFrom,
  ]
    .filter((r) => r && r.id !== parent?.id)
    .slice(0, 12);
  const first = row.name.split(" ")[0];
  const value = (f: (typeof shown)[number]) =>
    f.kind === "link" ? (
      resolve(fields[f.key]) ? (
        <Link className="mention" href={resolve(fields[f.key])!.href}>
          {resolve(fields[f.key])!.name}
        </Link>
      ) : (
        <span className="text-muted">Unknown</span>
      )
    ) : f.kind === "long" || MENTION.test(fields[f.key]) ? (
      // Short fields can hold @-links too ("@[Brinehold](id), where his father fished").
      <Markdown
        text={hideUnknownMentions(fields[f.key], known)}
        resolve={resolve}
      />
    ) : (
      fields[f.key]
    );
  return (
    <article
      className="@container flex flex-col gap-5"
      data-testid="wiki-entry"
    >
      <Link
        href={playHref(campaignId, "/wiki")}
        className="self-start text-sm text-muted hover:underline"
      >
        ← Wiki
      </Link>
      <div className="flex flex-col">
        <div className="flex min-w-0 flex-col">
          {portrait ? (
            <BannerFigure
              src={portrait.url}
              focusY={portrait.focusY}
              alt={`Picture of ${row.name}`}
              heightClass="h-64 sm:h-64 xl:h-80"
            />
          ) : (
            <figure
              className="relative h-40 overflow-hidden rounded-xl border border-border sm:h-48"
              style={toneArtStyle(row.type)}
            >
              {/* Decoration only, drawn as an image so it isn't read or contrast-checked as text. */}
              <span
                aria-hidden="true"
                className="absolute right-6 bottom-20 opacity-50 sm:right-10"
              >
                <ToneGlyph
                  tone={typeTone(row.type)}
                  className="size-20 sm:size-28"
                />
              </span>
            </figure>
          )}
          <div
            className={`relative z-[1] mx-3 sm:mx-6 ${portrait ? "-mt-24 sm:-mt-20" : "-mt-16"}`}
          >
            <header className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <TypeBadge type={row.type} />
                <span>{def.label}</span>
                {parent && (
                  <>
                    <span aria-hidden>·</span>
                    <Link
                      href={wikiHref(campaignId, parent.id)}
                      className="hover:underline"
                    >
                      in {parent.name}
                    </Link>
                  </>
                )}
                {row.status && !isPc && (
                  <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                    {row.status}
                  </span>
                )}
                {row.tags.includes("player-authored") && (
                  <span className="rounded-full border border-accent px-2 py-0.5 text-xs text-accent">
                    Player-authored
                  </span>
                )}
                {row.tags.includes("rumor") && (
                  <span className="rounded-full border border-warn px-2 py-0.5 text-xs text-warn">
                    Rumor
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">
                  {row.name}
                </h1>
                {/* Favorites and recently viewed live on this device, per campaign, like the DM's wiki. */}
                <FavoriteButton
                  worldId={playSeenKey(campaignId)}
                  item={{ id: row.id, name: row.name, type: row.type }}
                />
              </div>
              <TrackView
                worldId={playSeenKey(campaignId)}
                item={{ id: row.id, name: row.name, type: row.type }}
              />
              {row.aliases.length > 0 && (
                <p className={small}>Also called {row.aliases.join(", ")}</p>
              )}
              {row.summary && (
                <p className="text-lg text-muted">{row.summary}</p>
              )}
              {row.tier !== "full" && (
                <p className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted">
                  {row.tier === "name"
                    ? "You know the name, and not much else yet."
                    : "You know a little. There may be more to learn."}
                </p>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Link
                  href={`${playHref(campaignId, "/pitch")}?to=${row.id}`}
                  className={`${buttonQuiet} min-h-9`}
                >
                  Pitch an addition
                </Link>
                {actions}
              </div>
            </header>
          </div>
        </div>
      </div>

      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_19rem] @4xl:items-start @4xl:gap-8">
        <div className="order-last flex flex-col gap-5">
          {quickKeys.length > 0 && (
            <aside aria-label={`${row.name} at the table`} className={panel}>
              <h2 className="eyebrow">At the table</h2>
              <dl className="flex flex-col gap-3">
                {quickKeys.map((k) => {
                  const f = def.fields.find((x) => x.key === k)!;
                  return (
                    <div key={k} className="flex flex-col gap-0.5">
                      <dt className="text-xs text-muted">{f.label}</dt>
                      <dd className="leading-snug">{value(f)}</dd>
                    </div>
                  );
                })}
              </dl>
            </aside>
          )}
          {(glance.length > 0 || parent) && (
            <aside
              aria-labelledby="facts-h"
              className={`${panel} overflow-hidden p-0 sm:p-0`}
            >
              <div
                className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5"
                style={toneArtStyle(row.type)}
              >
                <EntityTile
                  type={row.type}
                  name={row.name}
                  size="md"
                  className="bg-surface/70"
                />
                <div className="flex min-w-0 flex-col">
                  <h2
                    id="facts-h"
                    className="text-base leading-tight font-semibold text-text"
                  >
                    At a glance
                  </h2>
                  <span className="truncate text-xs font-semibold">
                    {def.label}
                    {row.status && !isPc ? ` · ${row.status}` : ""}
                  </span>
                </div>
              </div>
              <dl className="flex flex-col divide-y divide-border px-4 pb-4 sm:px-5 sm:pb-5">
                {parent && (
                  <div className="flex flex-col gap-1 py-3">
                    <dt className="eyebrow">Part of</dt>
                    <dd className="leading-snug">
                      <Link
                        href={wikiHref(campaignId, parent.id)}
                        className="mention"
                      >
                        {parent.name}
                      </Link>
                    </dd>
                  </div>
                )}
                {glance.map((f) => (
                  <div
                    key={f.key}
                    className="flex flex-col gap-1 py-3 last:pb-0"
                  >
                    <dt className="eyebrow">{f.label}</dt>
                    <dd className="leading-snug">{value(f)}</dd>
                  </div>
                ))}
              </dl>
            </aside>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {md && (
            <section aria-labelledby="about-h" className={panel}>
              <h2 id="about-h" className={panelTitle}>
                {PLACE_KINDS.has(row.type)
                  ? "About this place"
                  : `About ${first}`}
              </h2>
              <Markdown text={md} resolve={resolve} className="prose-lore" />
            </section>
          )}
          {children.length > 0 && (
            <section aria-labelledby="inside-h" className={panel}>
              <h2 id="inside-h" className={panelTitle}>
                Inside
              </h2>
              <EntryTiles campaignId={campaignId} rows={children} />
            </section>
          )}
          {connections.length > 0 && (
            <section aria-labelledby="links-h" className={panel}>
              <h2 id="links-h" className={panelTitle}>
                Connections
              </h2>
              <EntryTiles campaignId={campaignId} rows={connections} />
            </section>
          )}
          {!md && !children.length && !connections.length && (
            <p className={small}>
              That&apos;s all you know so far. Know more? Pitch an addition.
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

const PLACE_KINDS = new Set(["location", "site"]);

/** Linked entries as small cards with their type colour along the top, like the DM's lore cards. */
function EntryTiles({
  campaignId,
  rows,
}: {
  campaignId: string;
  rows: WikiRow[];
}) {
  return (
    <ul className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2 @5xl:grid-cols-3">
      {rows.map((r) => (
        <li key={r.id}>
          <Link
            href={wikiHref(campaignId, r.id)}
            data-tone={typeTone(r.type)}
            className="flex h-full items-center gap-3 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-accent"
          >
            <EntityTile type={r.type} name={r.name} size="sm" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold">{r.name}</span>
              <span className="truncate text-xs text-muted">
                {r.type === "pc" ? "Party member" : typeDef(r.type).label}
                {r.summary ? ` · ${r.summary}` : ""}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ---- Character -------------------------------------------------------------------------

const STAT_FIELDS: {
  key: keyof SheetView["stats"];
  label: string;
  mode?: "numeric";
}[] = [
  { key: "class", label: "Class" },
  { key: "level", label: "Level", mode: "numeric" },
  { key: "species", label: "Species" },
  { key: "ac", label: "AC", mode: "numeric" },
  { key: "hp_max", label: "Max HP", mode: "numeric" },
  { key: "speed", label: "Speed (ft)", mode: "numeric" },
  { key: "init", label: "Initiative bonus" },
  { key: "passive", label: "Passive Perception", mode: "numeric" },
];

/** One box per ability (issue #476). Saved back as the "Str +5, Dex +2" line the party strip reads. */
function SaveBonusFields({ saves }: { saves: string }) {
  const { bonus, rest } = parseSaves(saves);
  return (
    <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
      <span className="text-sm font-medium" id="save-bonuses-label">
        Save bonuses
      </span>
      <div
        className="grid grid-cols-3 gap-2 sm:grid-cols-6"
        role="group"
        aria-labelledby="save-bonuses-label"
      >
        {SAVE_ABILITIES.map((a) => (
          <label
            key={a.key}
            className="flex flex-col items-center gap-1 text-xs font-medium text-muted"
          >
            <abbr title={a.name} className="no-underline">
              {a.label}
            </abbr>
            <input
              name={`save_${a.key}`}
              aria-label={`${a.name} save bonus`}
              defaultValue={bonus[a.key] ?? ""}
              inputMode="text"
              maxLength={3}
              className={`${input} px-1 text-center`}
            />
          </label>
        ))}
      </div>
      <label className="mt-1 flex flex-col gap-1 text-xs text-muted">
        Other save notes (optional)
        <input
          name="save_rest"
          defaultValue={rest}
          maxLength={SAVE_NOTES_MAX}
          placeholder="Advantage vs poison"
          className={input}
        />
      </label>
    </div>
  );
}

export function CharacterSheetForm({
  campaignId,
  sheet,
  save,
  system = "dnd5e",
  build = true,
  rows = [],
  details = {},
  basePath = "",
  live = true,
  notes = [],
  preview,
}: {
  campaignId: string;
  sheet: SheetView;
  save: Action;
  /** The world's game system (World rules). 5e gets the full sheet; rules-light keeps the short one. */
  system?: string;
  /** 5e: true shows the Build editor; false the D&D Beyond-style sheet (Carter, Dec 10). */
  build?: boolean;
  /** What the player may see in the wiki, for the sheet's search box. */
  rows?: WikiRowLite[];
  /** Full spell cards by lower-case name (server-only data). */
  details?: Record<string, SpellDetail>;
  /** The page's own path, for the Build and Back links. */
  basePath?: string;
  /** False in previews: nothing saves. */
  live?: boolean;
  /** This player's quick notes from the sheet, newest first. */
  notes?: QuickNote[];
  /** A DM previewing as the player. */
  preview?: boolean;
}) {
  const label = "flex flex-col gap-1 text-sm font-medium";
  if (system !== "rules-light" && !build) {
    const full = initialSheet(sheet);
    const d = derive(full);
    const tSpells = turnSpells(full, d, details);
    return (
      <Sheet5eView
        live={{ campaignId: live ? campaignId : undefined, entityId: sheet.entityId, sheet: full, firstSave: !sheet.dnd5e }}
        name={sheet.name}
        portrait={sheet.portrait_url || sheet.stats.art_url || undefined}
        turn={turn5e(full, d, tSpells)}
        spells={tSpells}
        story={{ want: sheet.want, fear: sheet.fear, voice: sheet.voice, backstory: sheet.backstory }}
        rows={rows.map((r) => ({ id: r.id, name: r.name, type: r.type, summary: r.summary, aliases: r.aliases }))}
        buildHref={`${basePath}?build=1`}
        notes={notes}
        preview={preview}
      />
    );
  }
  if (system !== "rules-light") {
    return (
      <form action={save} aria-label={`${sheet.name} character page`} className="flex flex-col gap-3">
        <Link href={basePath || "?"} className="self-start text-sm text-muted hover:text-text hover:underline">
          ← Back to the sheet
        </Link>
        <input type="hidden" name="campaignId" value={campaignId} />
        <input type="hidden" name="entityId" value={sheet.entityId} />
        <Sheet5eForm
          name={sheet.name}
          summary={sheet.summary}
          initial={initialSheet(sheet)}
          links={{
            portrait_url: sheet.portrait_url,
            art_url: sheet.stats.art_url ?? "",
            ddb_url: sheet.ddb_url,
          }}
          story={{
            want: sheet.want,
            fear: sheet.fear,
            voice: sheet.voice,
            backstory: sheet.backstory,
          }}
        />
      </form>
    );
  }
  return (
    <form
      action={save}
      className="flex flex-col gap-5"
      aria-label={`${sheet.name} character page`}
    >
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="entityId" value={sheet.entityId} />
      <header className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="relative h-40 bg-surface-2 sm:h-56">
          {sheet.stats.art_url || sheet.portrait_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- player-supplied URL, any host
            <img
              src={sheet.stats.art_url || sheet.portrait_url}
              alt=""
              className="absolute inset-0 size-full object-cover object-[center_20%]"
            />
          ) : (
            <span className="hatch absolute inset-0" aria-hidden />
          )}
        </div>
        <div className="flex flex-wrap items-end gap-4 px-4 pb-4">
          <div className="relative z-10 -mt-10 shrink-0 rounded-lg bg-surface p-1 shadow-sm">
            {sheet.portrait_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- player-supplied URL, any host
              <img
                src={sheet.portrait_url}
                alt=""
                className="size-20 rounded-md object-cover"
              />
            ) : (
              <div
                className="flex size-20 items-center justify-center rounded-md border border-dashed border-border text-2xl text-muted"
                aria-hidden
              >
                {sheet.name.slice(0, 1)}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 pt-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              {sheet.name}
            </h1>
            {sheet.summary && <p className={small}>{sheet.summary}</p>}
          </div>
          {sheet.ddb_url && (
            <a
              href={sheet.ddb_url}
              target="_blank"
              rel="noreferrer"
              className="text-sm underline"
            >
              Open on D&amp;D Beyond
            </a>
          )}
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <fieldset className={`${card} grid grid-cols-2 gap-3 sm:grid-cols-3`}>
            <legend className="px-1 text-sm font-semibold">Quick stats</legend>
            {STAT_FIELDS.map((f) => (
              <label key={f.key} className={label}>
                {f.label}
                <input
                  name={`s_${f.key}`}
                  defaultValue={
                    (sheet.stats[f.key] as string | undefined) ?? ""
                  }
                  inputMode={f.mode}
                  className={input}
                />
              </label>
            ))}
            <SaveBonusFields saves={sheet.stats.saves ?? ""} />
            <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
              <span className="text-sm font-medium">Spell slots per level</span>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
                {Array.from({ length: 9 }, (_, i) => i + 1).map((l) => (
                  <label
                    key={l}
                    className="flex flex-col items-center gap-1 text-xs text-muted"
                  >
                    {l}
                    <input
                      name={`slot_${l}`}
                      aria-label={`Level ${l} slots`}
                      defaultValue={sheet.stats.slots?.[String(l)] ?? ""}
                      inputMode="numeric"
                      className={`${input} px-1 text-center`}
                    />
                  </label>
                ))}
              </div>
            </div>
          </fieldset>
          <fieldset className={`${card} flex flex-col gap-3`}>
            <legend className="px-1 text-sm font-semibold">
              Features and spells
            </legend>
            <label className={label}>
              Key features (one per line, “Name: what it does”)
              <textarea
                name="features"
                defaultValue={sheet.features}
                rows={4}
                className={`${input} py-2`}
              />
            </label>
            <label className={label}>
              Spells (one per line or comma separated)
              <textarea
                name="spells"
                defaultValue={sheet.spells.join("\n")}
                rows={3}
                className={`${input} py-2`}
              />
            </label>
          </fieldset>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <fieldset className={`${card} flex flex-col gap-3`}>
            <legend className="px-1 text-sm font-semibold">Who they are</legend>
            <label className={label}>
              What they want most right now
              <input name="want" defaultValue={sheet.want} className={input} />
            </label>
            <label className={label}>
              What they fear
              <input name="fear" defaultValue={sheet.fear} className={input} />
            </label>
            <label className={label}>
              Voice tip
              <input
                name="voice"
                defaultValue={sheet.voice}
                placeholder="Talks fast, says “honestly” a lot"
                className={input}
              />
            </label>
            <label className={label}>
              Backstory
              <textarea
                name="backstory"
                defaultValue={sheet.backstory}
                rows={5}
                className={`${input} py-2`}
              />
            </label>
          </fieldset>
          <fieldset className={`${card} flex flex-col gap-3`}>
            <legend className="px-1 text-sm font-semibold">
              Pictures and links
            </legend>
            <label className={label}>
              Face picture link (square, shown small)
              <input
                name="portrait_url"
                type="url"
                defaultValue={sheet.portrait_url}
                placeholder="https://…"
                className={input}
              />
            </label>
            <label className={label}>
              Full character picture link (shown big on your home page)
              <input
                name="art_url"
                type="url"
                defaultValue={sheet.stats.art_url ?? ""}
                placeholder="https://…"
                className={input}
              />
            </label>
            <label className={label}>
              D&amp;D Beyond character link
              <input
                name="ddb_url"
                type="url"
                defaultValue={sheet.ddb_url}
                placeholder="https://www.dndbeyond.com/characters/…"
                className={input}
              />
            </label>
          </fieldset>
        </div>
      </div>
      <button className={`${button} self-start`}>Save character</button>
    </form>
  );
}

// ---- Aids ------------------------------------------------------------------------------

export function AidsView({
  sheet,
  spells,
  seed,
  details = {},
  campaignId,
  system = "dnd5e",
}: {
  sheet: SheetView;
  spells: { name: string; level: number | null; line: string }[];
  seed: string;
  /** Full spell cards by lower-case name (server-only data, card #496). */
  details?: Record<string, SpellDetail>;
  /** Where HP, uses and slots save. Left out in previews. */
  campaignId?: string;
  /** The world's game system: every 5e character gets the full turn page, saved sheet or not. */
  system?: string;
}) {
  // Card #496 (layout B): with a full 5e sheet the four cards follow the character's class,
  // species and spells, and HP, rests, limited uses and slots live in the right column.
  // Older short sheets keep the simple cards (issue #415 layout).
  // Card #533: a 5e character whose sheet was never saved in the new form still gets the new page
  // (it showed the old cards before), carried over from the short sheet like the Character tab.
  const full = sheet.dnd5e ? readSheet(sheet.dnd5e) : system !== "rules-light" ? initialSheet(sheet) : null;
  const d = full ? derive(full) : null;
  // Spells from the compendium fill in what the SRD list doesn't know (homebrew, other books).
  const known = { ...details };
  for (const sp of spells) {
    const k = sp.name.toLowerCase();
    if (!known[k] && sp.line)
      known[k] = {
        name: sp.name,
        level: sp.level ?? 0,
        school: "",
        time: "Action",
        range: "",
        components: "",
        duration: "",
        ritual: false,
        attack: "",
        save: "",
        area: "",
        damage: "",
        heal: "",
        text: sp.line,
        higher: "",
      };
  }
  const tSpells = full && d ? turnSpells(full, d, known) : simpleSpells(spells);
  const t = full && d ? turn5e(full, d, tSpells) : turnCard(sheet.stats);
  const rp = roleplayCard(
    {
      name: sheet.name,
      want: sheet.want,
      fear: sheet.fear,
      voice: sheet.voice,
    },
    seed,
  );
  const stats = (
    d
      ? [
          ["AC", String(d.ac)],
          ["Init", signed(d.init)],
          ["Speed", `${d.speed} ft`],
          ["Prof", signed(d.pb)],
          ["Passive", String(d.passive.perception)],
        ]
      : [
          ["AC", sheet.stats.ac],
          ["HP", sheet.stats.hp_max],
          ["Speed", sheet.stats.speed],
          ["Passive", sheet.stats.passive],
        ]
  ).filter(([, v]) => v) as [string, string][];
  const features = sheet.features
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(":");
      return i > 0
        ? { name: l.slice(0, i).trim(), what: l.slice(i + 1).trim() }
        : { name: l, what: "" };
    });
  const who =
    d && full
      ? [speciesName(full), d.cls?.name, full.level].filter(Boolean).join(" ")
      : [sheet.stats.species, sheet.stats.class, sheet.stats.level]
          .filter(Boolean)
          .join(" ");
  return (
    <>
      <TurnBoard
        heading={<h1 className="text-2xl font-semibold tracking-tight">{sheet.name}&apos;s turn</h1>}
        sub={
          <>
            {/* Card #588: Start a new turn sits right by the class line. */}
            {who && <p className={small}>{who}</p>}
            {!d && stats.length > 0 && (
              <p className="text-sm text-muted">{stats.map(([k, v]) => `${k} ${v}`).join(" · ")}</p>
            )}
          </>
        }
        storeKey={`dmt-turn-${sheet.entityId}`}
        turn={t}
        speed={d ? d.speed : Number.parseInt(sheet.stats.speed ?? "", 10) || 30}
        spells={tSpells}
        slots={slotLine(sheet.stats.slots)}
        live={
          full
            ? { campaignId, entityId: sheet.entityId, sheet: full, firstSave: !sheet.dnd5e }
            : undefined
        }
        features={full ? [] : features}
        side={
          <>
            <section
              aria-label="Roleplay card"
              className={`${card} flex flex-col gap-2 border-l-4 border-l-[var(--gold)]`}
            >
              <h2 className={h2}>Stuck? Say one of these</h2>
              <ol className="flex flex-col gap-2">
                {rp.lines.map((l, i) => (
                  <li key={l} className="flex gap-2 text-sm leading-snug">
                    <span
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-bold"
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                    <span>{l}</span>
                  </li>
                ))}
              </ol>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Wants
                </dt>
                <dd>{rp.want}</dd>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Fears
                </dt>
                <dd>{rp.fear}</dd>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Voice
                </dt>
                <dd>{rp.voice}</dd>
              </dl>
            </section>
          </>
        }
        rules={<RulesWords words={GLOSSARY} />}
      />
    </>
  );
}

function speciesName(s: Sheet5e) {
  const sp = findSpecies(s.species);
  const sub = sp?.sub.find((x) => x.id === s.sub);
  return sub ? `${sp?.name} (${sub.name})` : (sp?.name ?? "");
}

// ---- Journal ---------------------------------------------------------------------------

const PRIVACY: Record<JournalPrivacy, string> = {
  private: "Only me",
  dm: "Me and the DM",
  party: "The whole party",
};

/** One colour per audience, so who can read an entry shows at a glance (player feedback, Dec 6). */
const PRIVACY_TONE: Record<JournalPrivacy, string> = {
  private: "border-border bg-surface-2 text-muted",
  dm: "border-dm-only-line bg-dm-only-soft text-dm-only",
  party: "border-pc/40 bg-pc/10 text-pc",
};

export function JournalView({
  campaignId,
  me,
  entries,
  names,
  save,
  remove,
}: {
  campaignId: string;
  me: string;
  entries: {
    id: string;
    user_id: string;
    title: string;
    body: string;
    privacy: JournalPrivacy;
    created_at: string;
  }[];
  names: Record<string, string>;
  save: Action;
  remove: Action;
}) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Journal</h1>
      <div className="grid gap-5 lg:grid-cols-[24rem_minmax(0,1fr)] lg:items-start">
        <form
          action={save}
          className={`${card} flex flex-col gap-3 lg:sticky lg:top-28`}
          aria-label="New journal entry"
        >
          <input type="hidden" name="campaignId" value={campaignId} />
          <input
            name="title"
            placeholder="Title"
            aria-label="Title"
            className={input}
          />
          <textarea
            name="body"
            rows={5}
            placeholder="What happened, what your character thinks…"
            aria-label="Entry"
            className={`${input} py-2`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm text-muted" htmlFor="privacy">
              Who can read it
            </label>
            <select
              id="privacy"
              name="privacy"
              defaultValue="private"
              className={`${input} w-auto`}
            >
              {Object.entries(PRIVACY).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button className={`${button} ml-auto`}>Save entry</button>
          </div>
        </form>
        <JournalList
          items={entries.map((e) => ({
            id: e.id,
            privacy: e.privacy,
            text: [
              e.title,
              e.body,
              e.user_id === me ? "" : (names[e.user_id] ?? ""),
            ].join(" "),
            at: e.created_at,
            node: (
              <article className={`${card} flex w-full flex-col gap-2`}>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>
                    {new Date(e.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                  {e.user_id !== me && (
                    <span>· {names[e.user_id] ?? "A player"}</span>
                  )}
                  <span
                    className={`rounded-full border px-2 py-0.5 font-medium ${PRIVACY_TONE[e.privacy]}`}
                  >
                    {PRIVACY[e.privacy]}
                  </span>
                </div>
                {e.title && <h2 className="font-semibold">{e.title}</h2>}
                {e.body && <Markdown text={e.body} />}
                {e.user_id === me && (
                  <form action={remove}>
                    <input type="hidden" name="campaignId" value={campaignId} />
                    <input type="hidden" name="id" value={e.id} />
                    <button className="text-sm text-muted underline">
                      Delete
                    </button>
                  </form>
                )}
              </article>
            ),
          }))}
        />
      </div>
    </>
  );
}

// ---- Party -----------------------------------------------------------------------------

export function PartyView({
  campaignId,
  roster,
  notes,
  save,
}: {
  campaignId: string;
  roster: RosterRow[];
  notes: { inventory: string; notes: string };
  save: Action;
}) {
  const players = roster.filter((r) => r.role === "player");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Party</h1>
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="Players">
          {players.map((p) => (
            <li key={p.user_id} className={`${card} py-3`}>
              <p className="font-medium">
                {p.pcs.map((c) => c.name).join(", ") || "No character yet"}
              </p>
              <p className={small}>played by {p.display_name || "a player"}</p>
            </li>
          ))}
        </ul>
        <form
          action={save}
          className={`${card} flex flex-col gap-3`}
          aria-label="Party notes"
        >
          <input type="hidden" name="campaignId" value={campaignId} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Shared inventory
            <textarea
              name="inventory"
              defaultValue={notes.inventory}
              rows={6}
              placeholder="Gold, rope, the strange key…"
              className={`${input} py-2`}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Shared notes
            <textarea
              name="notes"
              defaultValue={notes.notes}
              rows={6}
              placeholder="Names, plans, debts…"
              className={`${input} py-2`}
            />
          </label>
          <p className={small}>
            Everyone in the party, and the DM, can edit these.
          </p>
          <button className={button}>Save party notes</button>
        </form>
      </div>
    </>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { BannerFigure } from "./banner-image";
import { FramedBanner, type Framing } from "./banner-crop";
import { MorphIn } from "./morph";
import { FavoriteButton, TrackView } from "./recent-client";
import type { MonsterData } from "@/features/compendium/monster";
import { StatBlock } from "@/features/compendium/stat-block";
import { CompendiumEntryView } from "@/features/compendium/entry-cards";
import { EMBED_KIND, KIND_LABEL, type ShownEntry } from "@/features/compendium/entry";
import { buttonQuiet } from "@/components/ui/styles";
import { Markdown, MentionLink, plainText, renderInline, type EmbedKind, type Resolver } from "@/lib/markdown";
import { TypeBadge } from "./mention-textarea";
import { EntityTile, ToneGlyph, toneArtStyle, typeTone } from "./type-tone";
import { parseClock, typeDef } from "./registry";
import { tagClass } from "./tags";

type Ref = { id: string; name: string; type: string };

export type EntityViewData = {
  entity: {
    id: string;
    name: string;
    type: string;
    summary: string;
    status: string;
    tags: string[];
    aliases: string[];
    visibility: string;
    fields: Record<string, string>;
  };
  open: { md?: string };
  dm: { md?: string; fields?: Record<string, string> };
  backlinks: (Ref & { context: string; dm_only: boolean })[];
  parent: Ref | null;
  children: Ref[];
  appearances: { kind: string; text: string; created_at: string; session: { id: string; number: number; title: string; campaign_id: string } | null }[];
  /** Every session the entry showed up in, oldest first. Falls back to the recent appearances when absent. */
  sessionsSeen?: { id: string; number: number; title: string }[];
};

/** Entity page body (T-01.01.03): header, summary, fields, notes, DM box, backlinks, appearances. */
export type StatLookup = Record<string, { name: string; data: Record<string, unknown>; source: string }>;

/**
 * Every lore page leads with a hero banner (personality pass, Dec 3): the portrait, or the
 * type's pattern art until one is added. The name card sits over it, except on places,
 * which keep the title under the banner (Verdigris place, variant A).
 */
const PLACE_TYPES = new Set(["location", "site"]);

export function EntityView({
  worldId,
  data,
  resolve,
  stats = {},
  entries = {},
  resolveLib,
  portrait,
  framing,
  aiPicture,
}: {
  /** Signed URL of the linked portrait. Undefined hides the slot; null shows the placeholder. */
  portrait?: string | null;
  /** The portrait's framing; when given, the banner gets the crop panel (card #423). */
  framing?: Framing;
  /** "Make a picture" with AI, beside Add image, when AI pictures are set up. */
  aiPicture?: ReactNode;
  worldId: string;
  data: EntityViewData;
  resolve: Resolver;
  stats?: StatLookup;
  /** Library entries for embeds, keyed `kind:lowercase name` (T-12.10). */
  entries?: Record<string, ShownEntry>;
  /** Resolves `@[Name](lib:id)` mentions of Library entries. */
  resolveLib?: Resolver;
}) {
  const { entity, open, dm } = data;
  // Spell, item and creature embeds from the Library (T-12.10).
  const embed = (kind: EmbedKind, name: string, key?: string): ReactNode => {
    const k = EMBED_KIND[kind];
    const e = entries[`${k}:${name.trim().toLowerCase()}`];
    if (!e)
      return (
        <p key={key} className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted">
          No {KIND_LABEL[k].toLowerCase()} called “{name}” in your library.
        </p>
      );
    return (
      <div key={key} className="max-w-xl">
        <CompendiumEntryView e={e} />
      </div>
    );
  };
  // Stat-block embeds (T-01.03.06): `[[stat:Name]]` lines, and a creature's "Stat block" field.
  const statBlock = (name: string, key?: string, link = true): ReactNode => {
    const s = stats[name.trim().toLowerCase()];
    if (!s && entries[`creature:${name.trim().toLowerCase()}`])
      return (
        <div key={key}>
          {embed("stat", name)}
          {link && (
            <Link href={`/library?q=${encodeURIComponent(name.trim())}`} className="mt-1 inline-block text-sm text-muted underline-offset-2 hover:underline">
              Open in Books and rules
            </Link>
          )}
        </div>
      );
    if (!s) {
      return (
        <p key={key} className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted">
          No compendium creature called “{name}”.{" "}
          {/* Stat blocks live in the Library (choice 11). */}
          <Link href={`/library?q=${encodeURIComponent(name.trim())}`} className="text-accent underline-offset-2 hover:underline">Find it</Link> or{" "}
          <Link href="/library/monsters?tab=build" className="text-accent underline-offset-2 hover:underline">make it</Link> in the Library.
        </p>
      );
    }
    return (
      <div key={key} className="max-w-xl">
        <StatBlock m={s.data as unknown as MonsterData} source={s.source} />
        {link && (
          <Link href={`/library?q=${encodeURIComponent(s.name)}`} className="mt-1 inline-block text-sm text-muted underline-offset-2 hover:underline">
            Open in Books and rules
          </Link>
        )}
      </div>
    );
  };
  const def = typeDef(entity.type);
  // A creature whose stat block is in the Library (compendium or your own entries).
  const sb = entity.type === "creature" ? entity.fields.statblock?.trim() : "";
  const libraryName = sb ? (stats[sb.toLowerCase()]?.name ?? (entries[`creature:${sb.toLowerCase()}`] ? sb : null)) : null;
  const href = (id: string) => `/w/${worldId}/lore/${id}`;
  const fieldValue = (key: string, kind: string, v: string) => {
    switch (kind) {
      case "link": {
        const target = resolve(v);
        return target ? <MentionLink {...target} /> : <span className="text-muted">(missing)</span>;
      }
      case "long":
        return <Markdown text={v} resolve={resolve} resolveLib={resolveLib} statBlock={statBlock} embed={embed} />;
      case "multi":
        return (
          <span className="flex flex-wrap gap-1">
            {v.split(",").map((x) => (
              <span key={x} className="rounded-full border border-border px-2 py-0.5 text-sm">
                {x.trim()}
              </span>
            ))}
          </span>
        );
      case "check":
        return <span>{v === "yes" ? "✓ Yes" : "No"}</span>;
      case "dice":
        return <code className="font-mono">{v}</code>;
      case "image":
        return (
          // eslint-disable-next-line @next/next/no-img-element -- user-supplied link, any host
          <img src={v} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-72 rounded-md border border-border object-contain" />
        );
      case "clock": {
        const c = parseClock(v);
        return c ? <ProgressClock {...c} /> : <span>{v}</span>;
      }
      default:
        // Short text can hold @-mentions and *emphasis* too; show them as links and styling, never as raw markup.
        return <span>{renderInline(v, { resolve, resolveLib })}</span>;
    }
  };
  const openFields = def.fields.filter((f) => !f.hidden && !f.dm && entity.fields[f.key]);
  const dmFields = def.fields.filter((f) => !f.hidden && f.dm && dm.fields?.[f.key]);
  const grouped = new Map<string, EntityViewData["backlinks"]>();
  for (const b of data.backlinks) grouped.set(b.type, [...(grouped.get(b.type) ?? []), b]);

  const isPlace = PLACE_TYPES.has(entity.type);
  const banner = portrait !== undefined;
  const overlap = banner && !isPlace;
  // First and latest sessions this entry showed up in, for the infobox.
  const seen =
    data.sessionsSeen ??
    [...new Map(data.appearances.flatMap((a) => (a.session ? [[a.session.id, a.session] as const] : []))).values()].sort((a, b) => a.number - b.number);
  const sessionsSeen = seen.length;
  // Only when the page itself is very wide (72rem+, a container query, so a docked panel counts): a square of
  // table-ready facts beside the picture (Carter, Dec 5-6). Those rows leave the infobox there.
  const QUICK: Record<string, string[]> = { npc: ["pronounce", "voice", "like"] };
  const quickKeys = overlap ? (QUICK[entity.type] ?? openFields.map((f) => f.key)).filter((k) => entity.fields[k]).slice(0, 3) : [];
  const lastSeen = seen.at(-1);
  // Places list the people and groups whose notes mention them, beside the facts.
  const here = isPlace ? [...new Map(data.backlinks.filter((b) => b.type === "npc" || b.type === "faction").map((b) => [b.id, b])).values()].slice(0, 8) : [];
  // Each block under the name card is its own titled panel, so the page reads as sections.
  const panel = "flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:p-5";
  const panelTitle = "text-base font-semibold";
  const addImage = (
    <Link href={`/w/${worldId}/assets`} className={`${buttonQuiet} min-h-9 gap-1.5 shadow-sm`} aria-label={`Add an image of ${entity.name} in Assets`}>
      <span aria-hidden="true">+</span> Add image
    </Link>
  );
  return (
    <article className="@container flex flex-col gap-5">
      <div className={overlap ? "flex flex-col @6xl:grid @6xl:grid-cols-[minmax(0,1fr)_19rem] @6xl:items-start @6xl:gap-8" : "contents"}>
      <div className={overlap ? "flex min-w-0 flex-col" : "contents"}>
      {banner && (
        <MorphIn id={entity.id}>
        {portrait ? (
          framing ? (
            <FramedBanner key={framing.assetId} src={portrait} alt={`Portrait of ${entity.name}`} heightClass={overlap ? "h-72 sm:h-64 xl:h-80" : "h-48 sm:h-56 xl:h-72"} framing={framing} />
          ) : (
            <BannerFigure src={portrait} alt={`Portrait of ${entity.name}`} heightClass={overlap ? "h-72 sm:h-64 xl:h-80" : "h-48 sm:h-56 xl:h-72"} />
          )
        ) : (
          <figure className={`relative overflow-hidden rounded-xl border border-border ${overlap ? "h-72 sm:h-64 xl:h-80" : "h-48 sm:h-56 xl:h-72"}`} style={toneArtStyle(entity.type)}>
            {/* Decoration only, drawn as an image so it isn't read or contrast-checked as text. */}
            <span aria-hidden="true" className={`absolute right-6 ${overlap ? "bottom-24" : "bottom-6"} opacity-50 sm:right-10`}>
              <ToneGlyph tone={typeTone(entity.type)} className="size-24 sm:size-32" />
            </span>
          </figure>
        )}
        </MorphIn>
      )}
      <div className={overlap ? "relative z-[1] mx-3 -mt-24 sm:mx-6 sm:-mt-20" : banner ? "-mt-1" : "contents"}>
      <header data-banner-cover={overlap && portrait ? "" : undefined} className={`flex flex-col gap-2 ${overlap ? "rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-5" : ""}`}>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <TypeBadge type={entity.type} />
          <span>{def.label}</span>
          {data.parent && (
            <>
              <span aria-hidden>·</span>
              <Link href={href(data.parent.id)} className="hover:underline">
                in {data.parent.name}
              </Link>
            </>
          )}
          {entity.status && (
            <span className="rounded-full border border-border px-2 py-0.5 text-xs">{entity.status}</span>
          )}
          {entity.visibility === "dm" ? (
            <span className="rounded-full bg-dm-only-soft px-2 py-0.5 text-xs font-medium text-dm-only">DM only</span>
          ) : (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium">Party can see</span>
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{entity.name}</h1>
          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 sm:justify-end">
            {banner && !portrait && addImage}
            {banner && aiPicture}
            <FavoriteButton worldId={worldId} item={{ id: entity.id, name: entity.name, type: entity.type }} />
            {/* The creature's stat block lives in the Library; its button sits up here (note on #234). */}
            {libraryName && (
              <Link href={`/library?q=${encodeURIComponent(libraryName)}`} className={`${buttonQuiet} min-h-9 shrink-0 gap-1.5`}>
                <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 20h16M5.5 20V5h3v15M8.5 20V7h3v13M13 20.2 15.6 6.4l2.9.6L16 20.7" />
                </svg>
                Open in Books and rules
              </Link>
            )}
            <Link href={`${href(entity.id)}/edit`} className={`${buttonQuiet} min-h-9 shrink-0`}>
              Edit
            </Link>
          </div>
          <TrackView worldId={worldId} item={{ id: entity.id, name: entity.name, type: entity.type }} />
        </div>
        {entity.aliases.length > 0 && <p className="text-sm text-muted">Also: {entity.aliases.join(", ")}</p>}
        {entity.summary && <p className="text-lg text-muted">{entity.summary}</p>}
        {entity.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label="Tags">
            {entity.tags.map((t) => (
              <li key={t}>
                <Link href={`/w/${worldId}/lore?tag=${encodeURIComponent(t)}`} className={`${tagClass(t)} rounded-full px-2 py-0.5 text-xs hover:underline`}>
                  #{t}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </header>
      </div>
      </div>
      {overlap && (
        <aside aria-label={`${entity.name} at the table`} className="hidden h-80 flex-col gap-3 overflow-hidden rounded-xl border border-border bg-surface p-5 @6xl:flex">
          <h2 className="eyebrow">At the table</h2>
          <dl className="flex flex-col gap-3">
            {quickKeys.map((k) => {
              const f = def.fields.find((x) => x.key === k)!;
              return (
                <div key={k} className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted">{f.label}</dt>
                  <dd className="line-clamp-2 leading-snug">{fieldValue(k, f.kind, entity.fields[k])}</dd>
                </div>
              );
            })}
            <div className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted">Last seen</dt>
              <dd className="line-clamp-2 leading-snug">{lastSeen ? `Session ${lastSeen.number}${lastSeen.title ? `: ${lastSeen.title}` : ""}` : "Not in a session yet"}</dd>
            </div>
          </dl>
        </aside>
      )}
      </div>

      <div className="grid gap-5 @4xl:grid-cols-[minmax(0,1fr)_19rem] @4xl:items-start @4xl:gap-8">
        <div className="flex flex-col gap-5 @4xl:sticky @4xl:top-20 @4xl:order-last">
        {/* Wiki-style infobox (personality pass #48): who or what this is, where it belongs, when it showed up, then its own facts. */}
        <aside aria-labelledby="facts-h" className={`${panel} overflow-hidden p-0 sm:p-0`}>
          <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5" style={toneArtStyle(entity.type)}>
            <EntityTile type={entity.type} name={entity.name} size="md" className="bg-surface/70" />
            <div className="flex min-w-0 flex-col">
              <h2 id="facts-h" className="text-base leading-tight font-semibold text-text">At a glance</h2>
              <span className="truncate text-xs font-semibold">{def.label}{entity.status ? ` · ${entity.status}` : ""}</span>
            </div>
          </div>
          <dl className="flex flex-col divide-y divide-border px-4 pb-4 sm:px-5 sm:pb-5">
            {data.parent && (
              <div className="flex flex-col gap-1 py-3 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-4 @4xl:flex @4xl:gap-1">
                <dt className="eyebrow">Part of</dt>
                <dd className="leading-snug">
                  <Link href={href(data.parent.id)} className="text-accent hover:underline">{data.parent.name}</Link>
                </dd>
              </div>
            )}
            <div className="flex flex-col gap-1 py-3 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-4 @4xl:flex @4xl:gap-1">
              <dt className="eyebrow">First seen</dt>
              <dd className="leading-snug">
                {seen.length > 0 ? (
                  <>
                    Session {seen[0].number}{seen[0].title ? `: ${seen[0].title}` : ""}
                    {sessionsSeen > 1 && <span className="text-muted"> · in {sessionsSeen} sessions</span>}
                  </>
                ) : (
                  <span className="text-muted">Not in a session yet</span>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-4 @4xl:flex @4xl:gap-1">
              <dt className="eyebrow">Linked from</dt>
              <dd className="leading-snug">
                <a href="#backlinks" className="hover:underline">{data.backlinks.length === 1 ? "1 page" : `${data.backlinks.length} pages`}</a>
              </dd>
            </div>
            {openFields.map((f) => (
              <div key={f.key} className={`flex flex-col gap-1 py-3 last:pb-0 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-4 @4xl:flex @4xl:gap-1 ${quickKeys.includes(f.key) ? "@6xl:hidden!" : ""}`}>
                <dt className="eyebrow">{f.label}</dt>
                <dd className="leading-snug">{fieldValue(f.key, f.kind, entity.fields[f.key])}</dd>
              </div>
            ))}
          </dl>
        </aside>
        {here.length > 0 && (
          <section aria-label="Who's here" className={panel}>
            <h2 className={panelTitle}>Who&rsquo;s here</h2>
            <ul className="flex flex-col divide-y divide-border">
              {here.map((b) => (
                <li key={b.id}>
                  <Link href={href(b.id)} className="flex items-center gap-3 py-2 text-sm hover:underline">
                    <EntityTile type={b.type} name={b.name} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                    <span className="text-xs text-muted">{typeDef(b.type).label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        </div>
      <div className="flex min-w-0 flex-col gap-5">

      {entity.type === "creature" && entity.fields.statblock && statBlock(entity.fields.statblock, undefined, false)}

      {open.md && (
        <section aria-labelledby="about-h" className={panel}>
          <h2 id="about-h" className={panelTitle}>
            {isPlace ? "About this place" : `About ${entity.name.split(" ")[0]}`}
          </h2>
          <Markdown text={open.md} resolve={resolve} resolveLib={resolveLib} statBlock={statBlock} embed={embed} />
        </section>
      )}

      {(dmFields.length > 0 || dm.md) && (
        <section aria-label="DM only" className="flex flex-col gap-3 rounded-xl border border-dm-only-line bg-dm-only-soft p-4 sm:p-5">
          <h2 className={`${panelTitle} text-dm-only`}>DM only</h2>
          {dmFields.length > 0 && (
            <dl className="flex flex-col gap-3">
              {dmFields.map((f) => (
                <div key={f.key} className="flex flex-col gap-1">
                  <dt className="eyebrow text-dm-only">{f.label}</dt>
                  <dd className="leading-snug">{fieldValue(f.key, f.kind, dm.fields![f.key])}</dd>
                </div>
              ))}
            </dl>
          )}
          {dm.md && (
            <div className={dmFields.length > 0 ? "border-t border-dm-only-line pt-3" : ""}>
              <Markdown text={dm.md} resolve={resolve} resolveLib={resolveLib} statBlock={statBlock} embed={embed} />
            </div>
          )}
        </section>
      )}

      {data.children.length > 0 && (
        <section aria-labelledby="inside-h" className={panel}>
          <h2 id="inside-h" className={panelTitle}>Inside</h2>
          {isPlace ? (
            <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3 2xl:grid-cols-3">
              {data.children.map((c) => (
                <li key={c.id}>
                  <Link href={href(c.id)} className="flex h-full items-center gap-3 overflow-hidden rounded-xl border border-border bg-surface p-3 transition-colors hover:border-accent sm:flex-col sm:items-stretch sm:gap-0 sm:p-0">
                    <EntityTile type={c.type} name={c.name} size="card" />
                    <span className="flex flex-col sm:p-3">
                      <span className="font-semibold">{c.name}</span>
                      <span className="text-xs text-muted">{typeDef(c.type).label}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {data.children.map((c) => (
                <li key={c.id}>
                  <Link href={href(c.id)} className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-sm hover:border-accent">
                    <TypeBadge type={c.type} /> {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={panel} aria-labelledby="backlinks">
        <h2 id="backlinks" className={panelTitle}>
          Linked from <span className="font-normal text-muted">({data.backlinks.length})</span>
        </h2>
        {data.backlinks.length === 0 && <p className="text-sm text-muted">Nothing links here yet. Type @{entity.name.split(" ")[0]} in any note to link it.</p>}
        {[...grouped].map(([type, links]) => (
          <div key={type} className="flex flex-col gap-1">
            <h3 className="eyebrow">{typeDef(type).plural}</h3>
            <ul className="flex flex-col gap-1">
              {links.map((b) => (
                <li key={`${b.id}-${b.dm_only}`} className="flex flex-col gap-0.5 rounded-lg bg-surface-2 px-3 py-2">
                  <Link href={href(b.id)} className="font-medium hover:underline">
                    {b.name}
                  </Link>
                  {b.context && <p className={`text-sm ${b.dm_only ? "text-dm-only" : "text-muted"}`}>{b.dm_only && "DM: "}{plainText(b.context)}</p>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      </div>
      </div>
    </article>
  );
}

/** A Blades-style progress clock: a ring cut into segments, some filled. */
export function ProgressClock({ filled, total }: { filled: number; total: number }) {
  const r = 14;
  const seg = (i: number) => {
    const a0 = (i / total) * 2 * Math.PI - Math.PI / 2;
    const a1 = ((i + 1) / total) * 2 * Math.PI - Math.PI / 2;
    return `M16 16 L${16 + r * Math.cos(a0)} ${16 + r * Math.sin(a0)} A${r} ${r} 0 0 1 ${16 + r * Math.cos(a1)} ${16 + r * Math.sin(a1)} Z`;
  };
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 32 32" className="size-8" role="img" aria-label={`${filled} of ${total} segments filled`}>
        {Array.from({ length: total }, (_, i) => (
          <path key={i} d={seg(i)} fill={i < filled ? `var(--heat-${filled / total < 0.34 ? 1 : filled / total < 0.67 ? 2 : 3})` : "var(--surface-2)"} stroke="var(--border)" strokeWidth="1" />
        ))}
      </svg>
      <span className="font-mono text-sm">
        {filled}/{total}
      </span>
    </span>
  );
}

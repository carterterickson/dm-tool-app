import Link from "next/link";
import { card } from "@/components/ui/styles";
import { Markdown } from "@/lib/markdown";
import { HandoutView as PaperHandout, STYLES, type HandoutStyle } from "@/features/handouts/handout-view";
import type { HandoutView, LetterView } from "./data";
import { hideUnknownMentions, playHref, playerResolver, type WikiRow } from "./wiki";

// Player pages added with the live table (F-10.03, F-10.09): shared recaps, handouts, and More.

const h2 = "text-base font-semibold";
const small = "text-sm text-muted";

export type RecapView = { number: number; title: string; playDate: string | null; recap: string };

/** Strips the M2 recap prompts the DM didn't fill in. */
function cleanRecap(md: string) {
  return md.replace(/_Add [^_]*_/g, "").trim();
}

/** "Previously on" card for the player home: the latest recap the DM shared. */
export function PreviouslyOn({ campaignId, recap, rows }: { campaignId: string; recap: RecapView | null; rows: WikiRow[] }) {
  if (!recap) return null;
  const known = new Set(rows.map((r) => r.id));
  return (
    <section aria-label="Previously on" className={`${card} flex flex-col gap-2`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={h2}>Previously on…</h2>
        <Link href={playHref(campaignId, "/recaps")} className="text-sm text-muted hover:underline">
          All recaps
        </Link>
      </div>
      <p className={small}>
        Session {recap.number}
        {recap.title ? `: ${recap.title}` : ""}
      </p>
      <Markdown text={hideUnknownMentions(cleanRecap(recap.recap), known)} resolve={playerResolver(campaignId, rows)} />
    </section>
  );
}

export function RecapsView({ campaignId, recaps, rows }: { campaignId: string; recaps: RecapView[]; rows: WikiRow[] }) {
  const known = new Set(rows.map((r) => r.id));
  const resolve = playerResolver(campaignId, rows);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Session recaps</h1>
      {recaps.length === 0 && <p className={small}>No recaps yet. Your DM shares one after each session.</p>}
      <ol className="grid gap-3 lg:grid-cols-2 lg:items-start">
        {recaps.map((r) => (
          <li key={r.number} id={`s${r.number}`} className={`${card} flex scroll-mt-28 flex-col gap-2`}>
            <h2 className={`${h2} text-balance`}>
              Session {r.number}
              {r.title ? `: ${r.title}` : ""}
            </h2>
            {r.playDate && <p className={small}>{new Date(`${r.playDate}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p>}
            <Markdown text={hideUnknownMentions(cleanRecap(r.recap), known)} resolve={resolve} />
          </li>
        ))}
      </ol>
    </>
  );
}

export function HandoutsView({ handouts, letters = [] }: { handouts: HandoutView[]; letters?: LetterView[] }) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Handouts</h1>
      {handouts.length === 0 && letters.length === 0 && <p className={small}>Nothing yet. Letters, maps and posters your DM hands out show up here.</p>}
      {letters.length > 0 && (
        <ul aria-label="Letters and posters" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {letters.map((l) => (
            <li key={l.id} className="flex flex-col gap-2">
              <PaperHandout h={{ title: l.title, style: (STYLES.some((x) => x.key === l.style) ? l.style : "letter") as HandoutStyle, body: l.body, image: l.image }} />
              {l.justForMe && <span className="self-start rounded-full bg-dm-only-soft px-2 py-0.5 text-xs text-dm-only">Just for you</span>}
              {l.body.trim() && (
                // The paper card is a fixed page, so a long letter can run off it (Codex, PR #586).
                <details className="text-sm">
                  <summary className="cursor-pointer text-accent">Read it all</summary>
                  <div className="mt-2 flex flex-col gap-2 whitespace-pre-line">{l.body}</div>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {handouts.map((h) => (
          <li key={h.id} className={`${card} flex flex-col gap-2 ${h.justForMe ? "border-dm-only-line" : ""}`}>
            {h.kind === "image" && h.thumbUrl ? (
              <a href={h.url ?? h.thumbUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs */}
                <img loading="lazy" decoding="async" src={h.thumbUrl} alt={h.name} className="aspect-[4/3] w-full object-cover" />
              </a>
            ) : (
              h.url && (
                <a href={h.url} target="_blank" rel="noreferrer" className="flex min-h-24 items-center justify-center rounded-md bg-surface-2 text-sm font-medium">
                  Open {h.kind === "pdf" ? "PDF" : "file"}
                </a>
              )
            )}
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium">{h.name}</p>
              {h.justForMe && <span className="shrink-0 rounded-full bg-dm-only-soft px-2 py-0.5 text-xs text-dm-only">Just for you</span>}
            </div>
            {h.caption && <p className={small}>{h.caption}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}

const MORE = [
  { path: "/guide", label: "Campaign guide", hint: "Pitch, tone, character rules and table safety" },
  { path: "/maps", label: "Maps", hint: "World maps your DM has shared" },
  { path: "/live", label: "At the table", hint: "The map and turn order while a game is running" },
  { path: "/handouts", label: "Handouts", hint: "Letters, maps and pictures from your DM" },
  { path: "/recaps", label: "Recaps", hint: "What happened each session" },
  { path: "/journal", label: "Journal", hint: "Your notes" },
  { path: "/party", label: "Party", hint: "Who's at the table, shared loot and notes" },
  { path: "/pitch", label: "Pitch lore", hint: "Suggest a place, person or legend to your DM" },
  { path: "/models", label: "3D models", hint: "Ask your DM for a 3D model of your character or anything you know" },
];

/** Phone overflow menu: the sections that don't fit the bottom bar. */
export function MoreView({ campaignId }: { campaignId: string }) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">More</h1>
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
        {MORE.map((m) => (
          <li key={m.path}>
            <Link href={playHref(campaignId, m.path)} className="flex min-h-14 flex-col justify-center px-4 py-2 hover:bg-surface-2">
              <span className="font-medium">{m.label}</span>
              <span className={small}>{m.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/features/auth/actions";
import { FeedbackButton } from "@/features/feedback/feedback-button";
import { EntityTile } from "@/features/lore/type-tone";
import { NAV_ICON_PATHS } from "@/features/shell/nav-icons";
import { RailToggle } from "@/features/shell/rail-toggle";
import { LOCAL_MODE } from "@/lib/local-mode";
import { mySheets } from "./data";
import type { PlayerTab } from "./player-shell";
import { playHref } from "./wiki";

/** Line icons for the player sections, same grid and stroke as the DM rail (Dec 7 facelift). */
const ICONS: Record<string, ReactNode> = {
  home: NAV_ICON_PATHS.home,
  live: <><circle cx="12" cy="12" r="2.2" /><path d="M8 8a5.7 5.7 0 0 0 0 8M16 8a5.7 5.7 0 0 1 0 8M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 5.2a9.6 9.6 0 0 1 0 13.6" /></>,
  aids: <path d="M12 2.5 20.2 7.25v9.5L12 21.5l-8.2-4.75v-9.5zM12 7l4.6 8H7.4zM12 7L12 2.5M7.4 15L3.8 16.75M16.6 15L20.2 16.75" />,
  character: <><path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z" /><circle cx="12" cy="10" r="2.3" /><path d="M8.6 16a3.7 3.7 0 0 1 6.8 0" /></>,
  journal: <path d="M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v15H7.5A1.5 1.5 0 0 1 6 18.5V4zM6 18.5A1.5 1.5 0 0 1 7.5 17H19M9.5 8h6M9.5 11h4" />,
  pitch: <path d="M20 4c-6.5.3-11 4.5-12.3 11.3L6.5 20.5M8 14.8c3.8-.2 7.2-2.2 9.2-5.8M11.2 11.3h4.3" />,
  wiki: NAV_ICON_PATHS.lore,
  maps: NAV_ICON_PATHS.maps,
  handouts: <path d="M4 6.5h16v11H4zM4 6.5l8 6 8-6" />,
  recaps: NAV_ICON_PATHS.remember,
  party: NAV_ICON_PATHS.players,
  guide: <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5zM6.5 8h2.5M6.5 11h2.5M15 8h2.5M15 11h2.5" />,
  models: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  feedback: <path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z" />,
  tables: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  out: <path d="M9 20H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4M16 16l4-4-4-4M20 12H9" />,
};

export function PlayerIcon({ name, className = "size-[18px]" }: { name: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

type Item = { key: PlayerTab; label: string; path: string };
/** Grouped the way a player thinks: at the table, about me, about the world. */
export const RAIL_GROUPS: { label: string; items: Item[] }[] = [
  { label: "Play", items: [{ key: "home", label: "Home", path: "" }, { key: "live", label: "Live", path: "/live" }, { key: "aids", label: "My turn", path: "/aids" }] },
  { label: "You", items: [{ key: "character", label: "Character", path: "/character" }, { key: "journal", label: "Journal", path: "/journal" }, { key: "pitch", label: "Pitch lore", path: "/pitch" }] },
  {
    label: "World",
    items: [
      { key: "wiki", label: "Wiki", path: "/wiki" },
      // First-time review fix 11: the phone had the guide under More; the laptop menu had none.
      { key: "guide", label: "Campaign guide", path: "/guide" },
      { key: "maps", label: "Maps", path: "/maps" },
      { key: "handouts", label: "Handouts", path: "/handouts" },
      { key: "recaps", label: "Recaps", path: "/recaps" },
      { key: "party", label: "Party", path: "/party" },
      { key: "models", label: "3D models", path: "/models" },
    ],
  },
];

// Collapsed rail (html[data-rail=icons], shared with the DM rail): labels become screen-reader text.
const hideWhenIcons = "[html[data-rail=icons]_&]:sr-only";
const row = "flex min-h-9 w-full items-center gap-2.5 rounded-md px-3 text-sm";

/** The character you play in this campaign, at the top of the rail (Carter's note on pick A, Dec 7). */
async function RailCharacter({ campaignId, dm }: { campaignId: string; dm: boolean }) {
  const sheet = (await mySheets(campaignId).catch(() => []))[0];
  if (!sheet)
    return (
      <p className={`px-3 text-xs text-muted ${hideWhenIcons}`}>
        {dm ? "You're the DM here, so you have no character." : "No character yet. Pick or make one on Home."}
      </p>
    );
  const s = sheet.stats;
  const line = [s.species, s.class && `${s.class}${s.level ? ` ${s.level}` : ""}`].filter(Boolean).join(" ") || sheet.summary;
  const stats: [string, string | number | null | undefined][] = [["AC", s.ac], ["HP", s.hp_max], ["PP", s.passive]];
  return (
    <Link
      href={playHref(campaignId, "/character")}
      aria-label={`Your character: ${sheet.name}`}
      className="block rounded-lg border border-border bg-surface-2 p-2.5 hover:border-accent [html[data-rail=icons]_&]:border-0 [html[data-rail=icons]_&]:bg-transparent [html[data-rail=icons]_&]:p-0"
      data-testid="rail-character"
    >
      <span className="flex items-center gap-2.5">
        {sheet.portrait_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- player-supplied portrait URL
          <img src={sheet.portrait_url} alt="" className="size-10 shrink-0 rounded-full object-cover ring-2 ring-surface" />
        ) : (
          <EntityTile type="pc" name={sheet.name} className="size-10! shrink-0 rounded-full! text-sm!" />
        )}
        <span className={`min-w-0 ${hideWhenIcons}`}>
          <span className="block truncate font-display text-[15px] leading-tight font-semibold">{sheet.name}</span>
          {line && <span className="block truncate text-xs text-muted">{line}</span>}
        </span>
      </span>
      <span className={`mt-2 grid grid-cols-3 gap-1.5 ${hideWhenIcons}`}>
        {stats.map(([k, v]) => (
          <span key={k} className="rounded-md bg-surface py-0.5 text-center text-sm font-bold tabular-nums">
            <span className="block text-[10px] font-semibold tracking-wide text-muted">{k}</span>
            {v || "–"}
          </span>
        ))}
      </span>
    </Link>
  );
}

/**
 * Laptop left rail for the player portal (Dec 7 facelift, pick A: the DM's verdigris rail).
 * Campaign on top so a player always knows which table they're at, then their character in it,
 * then the sections in three groups. Phones keep the bottom tabs.
 */
export function PlayerRail({
  campaign,
  tab,
  preview,
}: {
  campaign: { id: string; name: string; worldName: string; isDm?: boolean };
  tab: PlayerTab;
  preview: boolean;
}) {
  return (
    <nav
      aria-label="Player sections"
      data-testid="player-rail"
      className="rail sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-0.5 self-start overflow-y-auto overscroll-contain border-r border-border bg-surface px-2.5 py-3 [scrollbar-width:thin] sm:flex print:hidden [html[data-rail=icons]_&]:w-16 [html[data-rail=icons]_&]:px-2"
    >
      <Link href={playHref(campaign.id, "")} className="mb-3 block rounded-md px-3 pt-1 pb-3 [html[data-rail=icons]_&]:px-0" title={campaign.name}>
        <span className={`block truncate text-[11px] font-semibold tracking-[0.08em] text-muted uppercase ${hideWhenIcons}`}>{campaign.worldName}</span>
        <span className={`mt-0.5 block font-display text-[17px] leading-snug font-semibold text-balance ${hideWhenIcons}`}>{campaign.name}</span>
        <span aria-hidden className="hidden size-10 items-center justify-center rounded-lg bg-accent-soft font-display text-sm font-bold [html[data-rail=icons]_&]:flex">
          {campaign.name.split(/\s+/).filter((w) => /^[A-Z0-9]/i.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("")}
        </span>
      </Link>
      <Suspense fallback={<div className="h-24 rounded-lg bg-surface-2" />}>
        <RailCharacter campaignId={campaign.id} dm={!!campaign.isDm && !preview} />
      </Suspense>
      {RAIL_GROUPS.map((g) => (
        <div key={g.label} className="contents">
          <p className={`mt-3 px-3 pb-1 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase [html[data-rail=icons]_&]:h-px [html[data-rail=icons]_&]:overflow-hidden [html[data-rail=icons]_&]:bg-border [html[data-rail=icons]_&]:p-0 [html[data-rail=icons]_&]:text-transparent`}>
            {g.label}
          </p>
          {g.items.map((t) => {
            const on = t.key === tab;
            return (
              <Link
                key={t.key}
                href={playHref(campaign.id, t.path)}
                aria-current={on ? "page" : undefined}
                title={t.label}
                className={`${row} ${on ? "rail-current" : "font-medium text-muted hover:bg-surface-2 hover:text-text"}`}
              >
                <PlayerIcon name={t.key} className={`size-[18px] ${on ? "text-accent" : ""}`} />
                <span className={hideWhenIcons}>{t.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
      <div className="mt-auto flex flex-col gap-0.5 border-t border-border pt-3">
        {/* A DM's preview shows the same rows a player sees (card #564); Sign out does nothing there. */}
        <>
            {!preview && (
            <FeedbackButton online={!LOCAL_MODE} triggerClassName={`${row} px-3! font-medium`}>
              <PlayerIcon name="feedback" />
              <span className={hideWhenIcons}>Feedback</span>
            </FeedbackButton>
            )}
            {/* Side by side so Sign out stays on screen on a 900px-high laptop (fix 11). */}
            <div className="grid grid-cols-2 gap-0.5 [html[data-rail=icons]_&]:grid-cols-1">
              <Link href="/play" title="Your tables" className={`${row} px-2! font-medium text-muted hover:bg-surface-2 hover:text-text`}>
                <PlayerIcon name="tables" />
                <span className={hideWhenIcons}>Tables</span>
              </Link>
              {preview ? (
                <button type="button" disabled title="Preview: exit it from the bar above" className={`${row} px-2! cursor-not-allowed font-medium text-muted`}>
                  <PlayerIcon name="out" />
                  <span className={hideWhenIcons}>Sign out</span>
                </button>
              ) : (
                <form action={signOut}>
                  <button title="Sign out" className={`${row} px-2! font-medium text-muted hover:bg-surface-2 hover:text-text`}>
                    <PlayerIcon name="out" />
                    <span className={hideWhenIcons}>Sign out</span>
                  </button>
                </form>
              )}
            </div>
        </>
        <RailToggle className="" />
      </div>
    </nav>
  );
}

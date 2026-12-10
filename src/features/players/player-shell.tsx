import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/features/auth/actions";
import { BackLink } from "@/components/ui/back-link";
import { HistoryBack } from "@/features/shell/history-back";
import type { PreviewInfo } from "./data";
import { PlayerMenu } from "./player-menu";
import { DmBar } from "./dm-bar";
import { PreviewBar } from "./preview-bar";
import { PlayerRail } from "./player-rail";
import { RAIL_RESTORE } from "@/features/shell/restore-scripts";
import { playHref } from "./wiki";
import { GameOn } from "./game-on";

export type PlayerTab = "home" | "live" | "wiki" | "maps" | "character" | "aids" | "handouts" | "recaps" | "journal" | "party" | "pitch" | "models" | "guide" | "more";

type TabDef = { key: PlayerTab; label: string; path: string };

/** Phone: five thumb-sized tabs; the rest sit under More. Live left the bar for the Game on banner (first-time review, choice 8 A). */
const PHONE_TABS: TabDef[] = [
  { key: "home", label: "Home", path: "" },
  { key: "character", label: "Character", path: "/character" },
  { key: "wiki", label: "Wiki", path: "/wiki" },
  { key: "aids", label: "My turn", path: "/aids" },
  { key: "more", label: "More", path: "/more" },
];
const UNDER_MORE: PlayerTab[] = ["live", "guide", "maps", "handouts", "recaps", "journal", "party", "pitch", "models", "more"];

/**
 * Player portal frame (T-10.02.06): tabs sit at the bottom on phones (thumb reach); laptops get
 * the left rail with the campaign and your character on top (Dec 7 facelift, Carter's pick A).
 * Players never see DM areas or the DM nav.
 */
export function PlayerShell({
  campaign,
  tab,
  banner,
  wide = true,
  back,
  dmHref,
  children,
}: {
  campaign: { id: string; name: string; worldName: string; preview?: PreviewInfo | null; isDm?: boolean; worldId?: string };
  /** The DM app page that matches this one (e.g. a wiki entry's own Lore page), for the DM's way back. */
  dmHref?: string;
  tab: PlayerTab;
  /** Shown above the page, e.g. "Viewing as Ana" for the DM. */
  banner?: ReactNode;
  /** Laptop pages use a wide column ("full" for the whole window); reading pages (guide, pitch, More) pass false for a narrow column. */
  wide?: boolean | "full";
  /** A page below a tab, e.g. the guide: "← More" above the page at every width. */
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  const nav = (tabs: TabDef[]) => (
    <>
      {tabs.map((t) => {
        const on = t.key === tab || (t.key === "more" && UNDER_MORE.includes(tab));
        return (
        <Link
          key={t.key}
          href={playHref(campaign.id, t.path)}
          aria-current={on ? "page" : undefined}
          className={`flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-md px-1 text-xs font-medium ${on ? "bg-accent-soft text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
        >
          {t.label}
        </Link>
        );
      })}
    </>
  );
  // "full": the character sheet's three columns (D&D Beyond layout) use the whole window.
  const w = wide === "full" ? "max-w-[1840px] lg:px-6" : wide ? "max-w-7xl lg:px-8" : "max-w-3xl";
  const preview = campaign.preview ?? null;
  return (
    <div className="flex min-h-full flex-1 flex-col pb-16 sm:flex-row sm:pb-0" data-preview={preview ? "" : undefined}>
      <script dangerouslySetInnerHTML={{ __html: RAIL_RESTORE }} />
      <PlayerRail campaign={campaign} tab={tab} preview={!!preview} />
      <div className="flex min-w-0 flex-1 flex-col">
      <header className="sticky top-0 z-10 bg-surface">
        {preview && <PreviewBar campaignId={campaign.id} preview={preview} />}
        {!preview && campaign.isDm && campaign.worldId && (
          <DmBar
            href={dmHref ?? (tab === "wiki" ? `/w/${campaign.worldId}/lore?as=players&campaign=${campaign.id}` : `/w/${campaign.worldId}/c/${campaign.id}`)}
            viewAs={`/w/${campaign.worldId}/c/${campaign.id}/players`}
          />
        )}
        {/* Phones: back, which table you're at, and one menu. Laptops have all of it in the rail. */}
        <div className="flex w-full items-center gap-2 border-b border-border px-4 py-2 sm:hidden">
          <Suspense>
            <HistoryBack fallback={back?.href} className="-ml-2" />
          </Suspense>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted">{campaign.worldName}</p>
            <p className="truncate text-sm font-semibold">{campaign.name}</p>
          </div>
          {/* A DM's preview has no account actions: the bar above holds Switch and Exit. */}
          {!preview && <PlayerMenu signOut={signOut} feedback />}
        </div>
      </header>
      {tab !== "live" && !preview && (
        <Suspense>
          <GameOn campaignId={campaign.id} />
        </Suspense>
      )}
      {banner}
      <main className={`mx-auto flex w-full ${w} flex-1 flex-col gap-5 px-4 py-5`}>
        <div className="-mb-3 hidden sm:block empty:hidden">
          <Suspense>
            <HistoryBack fallback={back?.href} className="-ml-2" />
          </Suspense>
        </div>
        {back ? (
          <BackLink href={back.href} label={back.label} className="-mb-3" />
        ) : (
          // Phones reach these tabs through More, so they get a way back to it.
          tab !== "more" && UNDER_MORE.includes(tab) && <BackLink href={playHref(campaign.id, "/more")} label="More" className="-mb-3 sm:hidden" />
        )}
        {children}
      </main>
      </div>
      <nav
        aria-label="Player sections"
        className="fixed inset-x-0 bottom-0 z-10 flex gap-1 border-t border-border bg-surface px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:hidden"
      >
        {nav(PHONE_TABS)}
      </nav>
    </div>
  );
}

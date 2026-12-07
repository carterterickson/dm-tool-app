import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/features/auth/actions";
import { BackLink } from "@/components/ui/back-link";
import { FeedbackButton } from "@/features/feedback/feedback-button";
import { HistoryBack } from "@/features/shell/history-back";
import { LOCAL_MODE } from "@/lib/local-mode";
import type { PreviewInfo } from "./data";
import { PlayerMenu } from "./player-menu";
import { DmBar } from "./dm-bar";
import { PreviewBar } from "./preview-bar";
import { playHref } from "./wiki";

export type PlayerTab = "home" | "live" | "wiki" | "maps" | "character" | "aids" | "handouts" | "recaps" | "journal" | "party" | "pitch" | "models" | "more";

type TabDef = { key: PlayerTab; label: string; path: string };

/** Laptop: every section across the top. */
const TABS: TabDef[] = [
  { key: "home", label: "Home", path: "" },
  { key: "live", label: "Live", path: "/live" },
  { key: "wiki", label: "Wiki", path: "/wiki" },
  { key: "maps", label: "Maps", path: "/maps" },
  { key: "character", label: "Character", path: "/character" },
  { key: "aids", label: "My turn", path: "/aids" },
  { key: "handouts", label: "Handouts", path: "/handouts" },
  { key: "recaps", label: "Recaps", path: "/recaps" },
  { key: "journal", label: "Journal", path: "/journal" },
  { key: "party", label: "Party", path: "/party" },
  { key: "pitch", label: "Pitch lore", path: "/pitch" },
  { key: "models", label: "3D models", path: "/models" },
];

/** Phone: five thumb-sized tabs; the rest sit under More. */
const PHONE_TABS: TabDef[] = [
  { key: "home", label: "Home", path: "" },
  { key: "live", label: "Live", path: "/live" },
  { key: "wiki", label: "Wiki", path: "/wiki" },
  { key: "aids", label: "My turn", path: "/aids" },
  { key: "more", label: "More", path: "/more" },
];
const UNDER_MORE: PlayerTab[] = ["maps", "character", "handouts", "recaps", "journal", "party", "pitch", "models", "more"];

/**
 * Player portal frame (T-10.02.06): phone-first. Tabs sit at the bottom on phones (thumb reach)
 * and across the top on laptops. Players never see DM areas or the DM nav.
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
  /** Laptop pages use the full width; reading pages (guide, pitch, More) pass false for a narrow column. */
  wide?: boolean;
  /** A page below a tab, e.g. the guide: "← More" above the page at every width. */
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  const nav = (tabs: TabDef[], phone: boolean) => (
    <>
      {tabs.map((t) => {
        const on = t.key === tab || (phone && t.key === "more" && UNDER_MORE.includes(tab));
        return (
        <Link
          key={t.key}
          href={playHref(campaign.id, t.path)}
          aria-current={on ? "page" : undefined}
          className={`flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-md px-1 text-xs font-medium sm:flex-none sm:px-2.5 sm:text-sm ${on ? "bg-accent-soft text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
        >
          {t.label}
        </Link>
        );
      })}
    </>
  );
  const w = wide ? "max-w-7xl lg:px-8" : "max-w-3xl";
  const preview = campaign.preview ?? null;
  return (
    <div className="flex min-h-full flex-1 flex-col pb-16 sm:pb-0" data-preview={preview ? "" : undefined}>
      <header className="sticky top-0 z-10 border-b border-border bg-surface">
        {preview && <PreviewBar campaignId={campaign.id} preview={preview} />}
        {!preview && campaign.isDm && campaign.worldId && (
          <DmBar
            href={dmHref ?? (tab === "wiki" ? `/w/${campaign.worldId}/lore?as=players&campaign=${campaign.id}` : `/w/${campaign.worldId}/c/${campaign.id}`)}
            viewAs={`/w/${campaign.worldId}/c/${campaign.id}/players`}
          />
        )}
        <div className={`mx-auto flex w-full ${w} items-center gap-2 px-4 py-2`}>
          <Suspense>
            <HistoryBack fallback={back?.href} className="-ml-2" />
          </Suspense>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted">{campaign.worldName}</p>
            <p className="truncate text-sm font-semibold">{campaign.name}</p>
          </div>
          {/* A DM's preview has no account actions: the bar above holds Switch and Exit. */}
          {!preview && (
            <>
              <FeedbackButton online={!LOCAL_MODE} triggerClassName="max-sm:hidden" />
              <Link href="/play" className="min-h-9 shrink-0 rounded-md px-2 py-2 text-sm text-muted hover:text-text max-sm:hidden">
                Tables
              </Link>
              <form action={signOut} className="shrink-0 max-sm:hidden">
                <button className="min-h-9 rounded-md px-2 text-sm text-muted hover:text-text">Sign out</button>
              </form>
              <div className="sm:hidden">
                <PlayerMenu signOut={signOut} feedback />
              </div>
            </>
          )}
        </div>
        <nav aria-label="Player sections" className={`mx-auto hidden w-full ${w} gap-1 overflow-x-auto px-4 pb-2 sm:flex`}>
          {nav(TABS, false)}
        </nav>
      </header>
      {banner}
      <main className={`mx-auto flex w-full ${w} flex-1 flex-col gap-5 px-4 py-5`}>
        {back ? (
          <BackLink href={back.href} label={back.label} className="-mb-3" />
        ) : (
          // Phones reach these tabs through More, so they get a way back to it.
          tab !== "more" && UNDER_MORE.includes(tab) && <BackLink href={playHref(campaign.id, "/more")} label="More" className="-mb-3 sm:hidden" />
        )}
        {children}
      </main>
      <nav
        aria-label="Player sections"
        className="fixed inset-x-0 bottom-0 z-10 flex gap-1 border-t border-border bg-surface px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:hidden"
      >
        {nav(PHONE_TABS, true)}
      </nav>
    </div>
  );
}

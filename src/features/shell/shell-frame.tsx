import { UpLink } from "@/components/ui/back-link";
import { UpdateBanner } from "./update-banner";
import type { Parent } from "./parent";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/features/auth/actions";
import { LOCAL_MODE } from "@/lib/local-mode";
import { FeedbackButton } from "@/features/feedback/feedback-button";
import type { SearchEntry } from "@/features/lore/search";
import { CommandPalette } from "./command-palette";
import { HistoryBack } from "./history-back";
import { AreaNavScroll } from "./area-nav-scroll";
import { CalmToggle } from "./calm-toggle";
import { RailToggle } from "./rail-toggle";
import { CALM_RESTORE, INK_ONCE, RAIL_RESTORE } from "./restore-scripts";
import { NavIcon } from "./nav-icons";
import { currentSub, GROUP_LABELS, HEAD_AREAS, navItems, subNav, type AreaKey, sessionTargets } from "./nav";
import { AreaHead } from "./area-head";
import { PhoneTabBar } from "./phone-tab-bar";
import { Switcher } from "./switcher";

/**
 * App shell markup: top bar with world and campaign switchers, area nav.
 * On phones the nav is a bottom bar (main areas + More); on laptops a left rail.
 * No server-only imports, so the live shell (a client component) can render it too.
 */
export type ShellWorld = {
  id: string;
  name: string;
  archived_at: string | null;
  campaigns: { id: string; name: string; archived_at: string | null; sessions?: { id: string; number: number; status: string }[] }[];
};

/** The shell's markup, fed with data. Also rendered with sample data on /dev/ui. */
export function ShellFrame({
  worlds: allWorlds,
  worldId,
  campaignId,
  area,
  paletteIndex,
  back,
  here,
  children,
}: {
  paletteIndex?: SearchEntry[];
  worlds: ShellWorld[];
  worldId?: string;
  campaignId?: string;
  area?: AreaKey;
  /** The page one step up, drawn as "↑ Lore" above the content. */
  back?: Parent | null;
  /** Where you are, to mark the open tab's sub-page in the rail. */
  here?: { pathname: string; search: string };
  wide?: boolean;
  children: ReactNode;
}) {
  const worlds = allWorlds.filter((w) => !w.archived_at);
  const world = worlds.find((w) => w.id === worldId);
  const campaigns = (world?.campaigns ?? []).filter((c) => !c.archived_at);
  const open = campaigns.find((c) => c.id === campaignId);
  const targets = sessionTargets(open?.sessions);
  const started = !!open?.sessions?.some((s) => s.status === "played");
  const subs = world ? subNav(area, world.id, campaignId, targets, started) : [];
  const sub = here ? currentSub(subs, here.pathname, here.search) : undefined;
  // Choice 2 A: campaign areas open the world's first campaign off its pages, and hide when there is none.
  const items = world ? navItems(world.id, campaignId, targets, campaignId ? undefined : campaigns[0]?.id).filter((i) => !i.needsCampaign) : [];
  const noCampaign = !!world && campaigns.length === 0;
  // Areas with a title block list their pages as tabs there, not in the rail (choice 4 A).
  const areaLabel = items.find((i) => i.key === area)?.label;
  const headed = !!area && HEAD_AREAS.includes(area) && !!areaLabel;

  return (
    <div className={`flex min-h-full flex-1 flex-col ${world ? "pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0 [html[data-framed]_&]:pb-0" : ""}`}>
      {/* Inside the Run viewer's frame the page shows alone (no top bar, nav or back link).
          Set before first paint so the chrome never flashes. */}
      <script dangerouslySetInnerHTML={{ __html: "if(window.self!==window.top)document.documentElement.dataset.framed='1';" + CALM_RESTORE + RAIL_RESTORE + INK_ONCE }} />
      <UpdateBanner />
      <header className="sticky top-0 z-10 flex print:hidden [html[data-framed]_&]:hidden items-center gap-3 border-b border-border bg-surface px-3 py-2 sm:gap-4 sm:px-4">
        {/* Back (the previous screen, browser style) and Up (one level up the path) sit side by
            side, so one is never mistaken for the other far away (note #201). */}
        <div className="-ml-1 flex shrink-0 items-center gap-1 sm:-ml-2">
          <Suspense>
            <HistoryBack fallback={back?.href} />
          </Suspense>
          {back && (
            <nav aria-label="Up a level" className="flex">
              <UpLink
                href={back.href}
                label={back.label}
                className="max-w-40 rounded-md px-2 hover:bg-surface-2 [&>span:last-child]:truncate max-sm:[&>span:last-child]:sr-only"
              />
            </nav>
          )}
        </div>
        <Link
          href="/worlds"
          aria-label="DM Tool home"
          title="DM Tool home"
          className="grid size-8 shrink-0 place-items-center rounded-md bg-accent font-display text-[14px] font-bold text-accent-text"
        >
          DM
        </Link>
        {/* Laptops: world › campaign on one line with room around them (note #248). */}
        <div className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-2">
          {world ? (
            <>
              {/* Phones show one title, the campaign; its menu lists the worlds too (choice 8). */}
              <div className={campaignId ? "flex min-w-0 max-sm:hidden" : "flex min-w-0"}>
                <Switcher
                  label="World"
                  variant="eyebrow"
                  value={`/w/${world.id}`}
                  homeHref={`/w/${world.id}`}
                  options={worlds.map((w) => ({ href: `/w/${w.id}`, label: w.name }))}
                />
              </div>
              <span aria-hidden className="hidden text-lg leading-none text-border sm:block">/</span>
              <Switcher
                label="Campaign"
                value={campaignId ? `/w/${world.id}/c/${campaignId}` : ""}
                placeholder={campaigns.length ? "All campaigns" : "No campaign yet"}
                options={[
                  ...campaigns.map((c) => ({
                    href: `/w/${world.id}/c/${c.id}`,
                    label: c.name,
                  })),
                  // Start a campaign lives in the switcher (Stage 9): it's how a campaign comes to be.
                  { href: `/w/${world.id}/start`, label: "+ Start a campaign" },
                ]}
                more={{ label: "Worlds", options: worlds.map((w) => ({ href: `/w/${w.id}`, label: w.id === world.id ? `${w.name} (overview)` : w.name })) }}
              />
            </>
          ) : (
            <>
              <span className="eyebrow">DM Tool</span>
              <Switcher
                label="World"
                value=""
                placeholder="Pick a world"
                options={worlds.map((w) => ({ href: `/w/${w.id}`, label: w.name }))}
              />
            </>
          )}
        </div>
        {world && <CommandPalette worldId={world.id} campaignId={campaignId} preload={paletteIndex} />}
        <CalmToggle className="ml-auto hidden shrink-0 sm:flex" />
        {/* Phones with a world keep Feedback in the More sheet so the campaign name has room (first-time review, fix 8). */}
        {LOCAL_MODE && <FeedbackButton triggerClassName={world ? "max-sm:hidden" : ""} />}
        {/* The local app has one DM and no accounts, so there is nothing to sign out of. */}
        {!LOCAL_MODE && (
          <form action={signOut} className="shrink-0 max-sm:ml-auto">
            <button className="min-h-9 rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-text">
              Sign out
            </button>
          </form>
        )}
      </header>

      <div className="flex flex-1 flex-col sm:flex-row">
        {world && (
          <PhoneTabBar items={items} area={area} worldHref={`/w/${world.id}`} worldName={world.name} feedback={LOCAL_MODE} />
        )}
        {world && (
          <div className="contents [html[data-framed]_&]:hidden">
          <AreaNavScroll area={area}>
            {(["campaign", "world", "tools"] as const).map((group, n) => (
              <div key={group} className="contents">
                <p className={`eyebrow hidden px-3 pb-1 sm:block ${n ? "mt-4 border-t border-border pt-3" : ""} [html[data-rail=icons]_&]:sm:h-0 [html[data-rail=icons]_&]:sm:overflow-hidden [html[data-rail=icons]_&]:sm:p-0 [html[data-rail=icons]_&]:sm:text-transparent`}>{GROUP_LABELS[group]}</p>
                {items.filter((i) => i.group === group).map((item) => (
                  <div key={item.key} className="contents">
                    <Link
                      href={item.href!}
                      aria-current={item.key === area ? (sub && !headed ? "true" : "page") : undefined}
                      title={item.label}
                      className={`flex shrink-0 items-center gap-2.5 rounded-md px-3 py-1.5 text-sm sm:py-2 ${item.key === area ? "bg-accent-soft font-semibold text-text" : "font-medium text-muted hover:bg-surface-2 hover:text-text"}`}
                    >
                      <NavIcon area={item.key} className={`size-[18px] ${item.key === area ? "text-accent" : ""}`} />
                      <span className="[html[data-rail=icons]_&]:sm:sr-only">{item.label}</span>
                    </Link>
                    {item.key === area && subs.length > 0 && !(headed && sub) && item.key !== "lore" && (
                      <ul aria-label={`${item.label} pages`} className="mb-1 ml-5 hidden flex-col gap-px border-l border-border pl-2 sm:flex [html[data-rail=icons]_&]:sm:hidden">
                        {subs.map((s) => (
                          <li key={s.href}>
                            <Link
                              href={s.href}
                              aria-current={s.href === sub ? "page" : undefined}
                              className={`block rounded-md px-2 py-1 text-[13px] ${s.href === sub ? "bg-surface-2 font-semibold text-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                            >
                              {s.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
                {group === "campaign" && noCampaign && (
                  <Link
                    href={`/w/${world.id}/start`}
                    aria-current={here?.pathname === `/w/${world.id}/start` ? "page" : undefined}
                    title="Start a campaign"
                    className={`flex shrink-0 items-center gap-2.5 rounded-md px-3 py-1.5 text-sm font-semibold text-accent sm:py-2 ${here?.pathname === `/w/${world.id}/start` ? "bg-accent-soft" : "hover:bg-surface-2"}`}
                  >
                    <span aria-hidden className="grid size-[18px] place-items-center text-base leading-none">+</span>
                    <span className="[html[data-rail=icons]_&]:sm:sr-only">Start a campaign</span>
                  </Link>
                )}
              </div>
            ))}
            <RailToggle />
          </AreaNavScroll>
          </div>
        )}
        <div id="main-content" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {headed && sub && <AreaHead label={areaLabel!} subs={subs} current={sub} />}
          {children}
        </div>
      </div>
    </div>
  );
}

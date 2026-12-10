"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { areaForPath, campaignInPath, isBarePath, shellContext, worldInPath } from "./area";
import { AreaOverrideProvider, type Override } from "./area-override";
import { UpSlotProvider, type PageUp } from "@/components/ui/back-link";
import { parentOf } from "./parent";
import { NavTransition } from "./nav-progress";
import { ShellFrame, type ShellWorld } from "./shell-frame";

/**
 * The shell for every world page and the Library. It lives in the app layout, so a nav
 * tap swaps only the content beside the nav: the top bar and tabs never blank out.
 * The active tab, world and campaign come from the URL; see shellContext for the fallbacks.
 */
export function LiveShell({
  worlds,
  defaultWorldId,
  children,
}: {
  worlds: ShellWorld[];
  defaultWorldId: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.get("campaign") ?? undefined;
  const embed = params.get("embed") === "1";

  // Remember the world and campaign last shown in a URL, for pages that don't name one.
  const [last, setLast] = useState<{ world?: string; campaign?: string }>({});
  // A page that knows better than its path (a session's pages) sets its own area and Up link.
  const [override, setOverride] = useState<Override | null>(null);
  const own = override?.pathname === pathname ? override : null;
  // A page that names its own Up link (an entry's type, "Encounters") hands it to the shell's top bar.
  const [pageUp, setPageUp] = useState<PageUp | null>(null);
  const up = pageUp?.pathname === pathname ? { href: pageUp.href, label: pageUp.label } : null;
  const urlWorld = worldInPath(pathname);
  const urlCampaign = campaignInPath(pathname) ?? query;
  if (urlWorld && (urlWorld !== last.world || (urlCampaign && urlCampaign !== last.campaign))) {
    setLast({ world: urlWorld, campaign: urlCampaign ?? (urlWorld === last.world ? last.campaign : undefined) });
  }

  const { worldId, campaignId } = shellContext(worlds, {
    pathname,
    query,
    lastWorld: last.world,
    defaultWorld: defaultWorldId,
    lastCampaign: last.campaign,
  });

  // Inside the Run viewer's frame, mark the page so ShellFrame's chrome stays hidden after
  // later navigations in the frame (the first page, with ?embed=1, skips ShellFrame's script).
  useEffect(() => {
    if (window.self !== window.top) document.documentElement.dataset.framed = "1";
  }, []);

  // The Run viewer asks for the page alone (no top bar, nav or back link).
  // Pages it reaches by later clicks hide the chrome too, from ShellFrame.
  if (isBarePath(pathname) || embed) return <AreaOverrideProvider set={setOverride}>{children}</AreaOverrideProvider>;
  return (
    <ShellFrame
      worlds={worlds}
      worldId={worldId}
      campaignId={campaignId}
      area={own?.area ?? areaForPath(pathname)}
      back={own ? own.back : (up ?? parentOf(pathname))}
      here={{ pathname, search: params.toString() }}
    >
      <UpSlotProvider value={setPageUp}>
        <AreaOverrideProvider set={setOverride}>
          <NavTransition>{children}</NavTransition>
        </AreaOverrideProvider>
      </UpSlotProvider>
    </ShellFrame>
  );
}

import { areaFor, type AreaKey } from "./nav";

/**
 * Which nav area a page belongs to, read from its path (the list lives in nav.ts).
 * The app layout's shell stays mounted between pages, so it works this out itself.
 */
export function areaForPath(pathname: string): AreaKey | undefined {
  return areaFor(pathname);
}

/**
 * World pages drawn without the app shell: print sheets, the news sheet, and the
 * player-facing windows (view as player, the live mirror) the DM shows the table.
 */
export function isBarePath(pathname: string): boolean {
  return (
    /^\/w\/[^/]+\/print(\/|$)/.test(pathname) ||
    /^\/w\/[^/]+\/c\/[^/]+\/(world\/news|players\/view|players\/live)(\/|$)/.test(pathname)
  );
}

/** The campaign in a world path, if any. */
export function campaignInPath(pathname: string): string | undefined {
  return pathname.match(/^\/w\/[^/]+\/c\/([^/]+)/)?.[1];
}

/** The world id in a world path, if any. */
export function worldInPath(pathname: string): string | undefined {
  return pathname.match(/^\/w\/([^/]+)/)?.[1];
}

type WorldLike = { id: string; archived_at: string | null; campaigns: { id: string; archived_at: string | null }[] };

/**
 * Which world and campaign the shell shows. World: the one in the path, else the last one
 * seen, else the one opened last time, else the first. Campaign: the path's, then
 * ?campaign=, then the last one picked in this world, else the world's first campaign,
 * so Prep, Story, World, Run and Remember always lead somewhere.
 */
export function shellContext(
  worlds: WorldLike[],
  pick: { pathname: string; query?: string; lastWorld?: string; defaultWorld?: string | null; lastCampaign?: string },
): { worldId?: string; campaignId?: string } {
  const live = worlds.filter((w) => !w.archived_at);
  const world =
    [worldInPath(pick.pathname), pick.lastWorld, pick.defaultWorld ?? undefined]
      .map((id) => live.find((w) => w.id === id))
      .find(Boolean) ?? live[0];
  if (!world) return {};
  const campaigns = world.campaigns.filter((c) => !c.archived_at);
  const campaign =
    [campaignInPath(pick.pathname), pick.query, pick.lastCampaign]
      .map((id) => campaigns.find((c) => c.id === id))
      .find(Boolean) ?? campaigns[0];
  return { worldId: world.id, campaignId: campaign?.id };
}

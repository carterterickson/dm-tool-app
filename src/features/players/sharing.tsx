import { dmHandouts, dmMapShares, dmPlayersPage } from "./data";
import * as actions from "./actions";
import { HandoutsAdmin, MapSharingAdmin } from "./handouts-admin";

type World = { id: string; campaigns: { id: string; name: string; archived_at: string | null }[] };

/** The campaign a world page shares with: ?campaign= when it's this world's, else the first live one. */
export function sharingCampaign(world: World, query: unknown) {
  const live = world.campaigns.filter((c) => !c.archived_at);
  return live.find((c) => c.id === query) ?? live[0];
}

/** Handouts page: reveal handouts to the party or one player (moved from Players, choice 10). */
export async function ShareHandouts({ world, query }: { world: World; query: unknown }) {
  const c = sharingCampaign(world, query);
  if (!c) return null;
  const [people, handouts] = await Promise.all([
    dmPlayersPage(c.id).then((d) => d.people).catch(() => []),
    dmHandouts(c.id).catch(() => ({ assets: [], reveals: [] })),
  ]);
  return (
    <div id="share" className="mx-auto w-full max-w-4xl scroll-mt-16 px-4 pb-8">
      <HandoutsAdmin worldId={world.id} campaignId={c.id} assets={handouts.assets} reveals={handouts.reveals} people={people} reveal={actions.revealHandout} hide={actions.hideHandout} />
    </div>
  );
}

/** Maps page: which world maps players can browse (moved from Players, choice 10). */
export async function ShareMaps({ world, query }: { world: World; query: unknown }) {
  const c = sharingCampaign(world, query);
  if (!c) return null;
  const maps = await dmMapShares(c.id).catch(() => []);
  return (
    <div id="share" className="mx-auto w-full max-w-4xl scroll-mt-16 px-4 pb-8">
      <MapSharingAdmin worldId={world.id} campaignId={c.id} maps={maps} share={actions.shareMap} />
    </div>
  );
}

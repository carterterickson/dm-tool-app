import { campaignPlaces } from "./data";
import { PartyHere } from "./party-here";

/** Server wrapper: the "Party is here" control for a location or site page. */
export async function PlaceParty({ worldId, placeId }: { worldId: string; placeId: string }) {
  return <PartyHere placeId={placeId} campaigns={await campaignPlaces(worldId)} />;
}

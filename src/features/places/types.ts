/** Entity types the party can be at. */
export const PLACE_TYPES = ["location", "site"] as const;

export type CampaignPlace = { id: string; name: string; placeId: string | null };

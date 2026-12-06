"use client";

import { PartyHere } from "@/features/places/party-here";
import type { CampaignPlace } from "@/features/places/types";

export function PreviewParty({ placeId, campaigns }: { placeId: string; campaigns: CampaignPlace[] }) {
  return <PartyHere placeId={placeId} campaigns={campaigns} set={async () => {}} />;
}

"use client";

import type { ComponentProps } from "react";
import { liveMapsApi } from "@/features/assets/live-api";
import { setCurrentPlace } from "@/features/places/actions";
import { WorldMapWorkspace } from "./world-map";

type Props = Omit<ComponentProps<typeof WorldMapWorkspace>, "api" | "worldHref" | "mapHref" | "partyPlace"> & {
  worldId: string;
  campaign?: { id: string; name: string; placeId: string | null };
};

/** The world map page in the app: real server actions, links into lore and other maps. */
export function LiveWorldMap({ worldId, campaign, ...props }: Props) {
  return (
    <WorldMapWorkspace
      api={liveMapsApi}
      worldHref={(id) => `/w/${worldId}/lore/${id}`}
      mapHref={(id) => `/w/${worldId}/maps/${id}`}
      partyPlace={
        campaign && {
          placeId: campaign.placeId,
          campaignName: campaign.name,
          onMove: (placeId) => void setCurrentPlace({ campaignId: campaign.id, placeId }).catch(() => {}),
        }
      }
      {...props}
    />
  );
}

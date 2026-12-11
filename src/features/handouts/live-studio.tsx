"use client";

import { type ComponentProps, useMemo } from "react";
import {
  deleteHandout,
  giveHandout,
  givenTo,
  revealHandout,
  saveHandout,
  takeBackHandout,
} from "./actions";
import type { ShareApi } from "./give-to";
import { HandoutStudio, type HandoutsApi } from "./handout-studio";

export function LiveHandoutStudio({
  worldId,
  campaign,
  ...props
}: Omit<ComponentProps<typeof HandoutStudio>, "api" | "share"> & {
  worldId: string;
  campaign?: {
    id: string;
    name: string;
    people: { user_id: string; display_name: string }[];
  };
}) {
  const api: HandoutsApi = {
    save: (h) => saveHandout({ ...h, worldId }),
    remove: deleteHandout,
    reveal: revealHandout,
  };
  // Stable, so the Give to row reads who has a handout once per handout, not on every keystroke.
  const share = useMemo<ShareApi | undefined>(
    () =>
      campaign
        ? {
            campaignId: campaign.id,
            campaignName: campaign.name,
            people: campaign.people,
            givenTo,
            give: (g) => giveHandout(g),
            takeBack: takeBackHandout,
          }
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [campaign?.id],
  );
  return <HandoutStudio api={api} worldId={worldId} share={share} {...props} />;
}

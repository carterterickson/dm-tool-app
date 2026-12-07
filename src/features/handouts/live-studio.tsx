"use client";

import type { ComponentProps } from "react";
import { deleteHandout, revealHandout, saveHandout } from "./actions";
import { HandoutStudio, type HandoutsApi } from "./handout-studio";

export function LiveHandoutStudio({ worldId, ...props }: Omit<ComponentProps<typeof HandoutStudio>, "api"> & { worldId: string }) {
  const api: HandoutsApi = {
    save: (h) => saveHandout({ ...h, worldId }),
    remove: deleteHandout,
    reveal: revealHandout,
  };
  return <HandoutStudio api={api} worldId={worldId} {...props} />;
}

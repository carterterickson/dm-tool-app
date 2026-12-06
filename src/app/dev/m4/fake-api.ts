"use client";

import type { MapsApi } from "@/features/maps/api";

/** In-memory stand-ins for the map server actions (dev previews only). */
export const fakeMapsApi: MapsApi = {
  saveState: async () => {},
  saveMap: async () => {},
};

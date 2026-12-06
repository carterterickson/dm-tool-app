"use client";

import type { ComponentProps } from "react";
import { liveMapsApi } from "@/features/assets/live-api";
import { MapWorkspace } from "./map-workspace";

export function LiveMap(props: Omit<ComponentProps<typeof MapWorkspace>, "api">) {
  return <MapWorkspace api={liveMapsApi} {...props} />;
}

"use client";

import { useState } from "react";
import { liveBuilderApi } from "./live";
import { MapBuilder } from "./map-builder";
import { fromTemplate, type TemplateKey } from "./templates";
import type { BuildDoc } from "./doc";

export function LiveMapBuilder({ worldId, initial, mapId, template, seed }: { worldId: string; initial: BuildDoc | null; mapId: string | null; template: TemplateKey; seed: number }) {
  const [start] = useState(() => initial ?? fromTemplate(template, seed));
  return <MapBuilder worldId={worldId} api={liveBuilderApi} initial={start} mapId={mapId} backHref={mapId ? `/w/${worldId}/maps/${mapId}` : `/w/${worldId}/maps`} mapHref={(id) => `/w/${worldId}/maps/${id}`} />;
}

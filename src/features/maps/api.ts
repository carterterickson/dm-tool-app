import type { Grid } from "./geometry";
import type { MapState } from "./state";

export type MapRecord = {
  id: string;
  worldId: string;
  name: string;
  kind: "battle" | "world";
  grid: Grid;
  tags: string[];
  notes: string;
  /** The bigger map this one sits inside (maps.parent_id). */
  parentId: string | null;
  /** World maps: pins, regions, routes, party marker. */
  features: import("./world").Feature[];
  /** Signed URL of the map image, with its pixel size. */
  image: { src: string; width: number; height: number } | null;
};

/** Everything the map page writes. Server actions in the app; fakes on /dev previews. */
export type MapsApi = {
  saveState: (input: { mapId: string; sessionId: string | null; state: MapState }) => Promise<void>;
  saveMap: (input: { mapId: string; grid?: Grid; parentId?: string | null; name?: string; tags?: string[]; features?: import("./world").Feature[] }) => Promise<void>;
};

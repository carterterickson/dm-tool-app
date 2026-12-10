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
  /** Combat on the map (Dec 10 picks): the Add creatures drawer and a session's live fight. */
  browseCreatures?: (input: { q?: string; cr?: "" | "0-1" | "2-4" | "5-10" | "11-16" | "17+"; type?: string; mine?: boolean }) => Promise<import("./fight-actions").CreatureHit[]>;
  getCreature?: (id: string) => Promise<{ id: string; name: string; data: Record<string, unknown> } | null>;
  mapEncounters?: (campaignId: string) => Promise<import("./fight-actions").MapEncounters>;
  saveCombat?: (input: { sessionId: string; combatId?: string; state: import("@/features/combat/combat").CombatState; active?: boolean }) => Promise<string>;
};

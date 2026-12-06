import type { FogArea, MapState } from "@/features/maps/state";
import type { RoomState } from "./types";

export type DungeonRoom = {
  id: string;
  name: string;
  summary: string;
  status: string;
  /** Player-safe fields plus the DM-only ones (this page is DM-only). */
  fields: Record<string, string>;
};

export type DungeonSite = {
  id: string;
  worldId: string;
  name: string;
  summary: string;
  status: string;
  fields: Record<string, string>;
  rooms: DungeonRoom[];
  traps: { id: string; name: string; summary: string; status: string; fields: Record<string, string> }[];
  /** The battle map linked to this site (maps.location_id), with the fog for this session. */
  map: { id: string; name: string; areas: FogArea[]; state: MapState } | null;
  maps: { id: string; name: string }[];
};

/** What the dungeon run view writes. Server actions in the app; fakes on /dev. */
export type DungeonApi = {
  setRoomState: (roomId: string, state: RoomState) => Promise<void>;
  addRoom: (input: { worldId: string; siteId: string; name: string; key: number }) => Promise<DungeonRoom>;
  setAlarm: (siteId: string, value: string) => Promise<void>;
  linkMap: (input: { siteId: string; mapId: string | null }) => Promise<{ areas: FogArea[]; state: MapState } | null>;
  linkArea: (input: { mapId: string; areaId: string; roomId: string | null }) => Promise<void>;
  revealArea: (input: { mapId: string; sessionId: string | null; areaId: string; op: "reveal" | "hide" }) => Promise<void>;
};

/** Live map pages listen here so a reveal from the room card shows at once (and reaches the TV). */
export const MAP_CHANNEL = "dm-tool-map";
export type MapChannelMessage = { type: "area-fog"; mapId: string; areaId: string; op: "reveal" | "hide" } | { type: "area-link"; mapId: string; areaId: string; roomId: string | null };

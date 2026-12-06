"use client";

import { DungeonRun } from "@/features/dungeons/dungeon-run";
import type { DungeonApi, DungeonRoom, DungeonSite } from "@/features/dungeons/api";
import { sampleMap, sampleMapState } from "../sample";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function sampleSite(): DungeonSite {
  const state = sampleMapState();
  state.areas = state.areas.map((a) => (a.id === "a1" ? { ...a, entityId: id(601) } : a.id === "a3" ? { ...a, entityId: id(603) } : a));
  const room = (n: number, key: string, name: string, status: string, fields: Record<string, string>): DungeonRoom => ({ id: id(n), name, summary: "", status, fields: { key, ...fields } });
  return {
    id: id(600),
    worldId: "00000000-0000-4000-8000-000000000001",
    name: "Mill cellars",
    summary: "Smugglers' caves under the burned tide mill",
    status: "active",
    fields: { alarm: "1/6", wandering: "2 giant rats\nGoblin patrol (3)\nDrowned smuggler (zombie)\nNothing, but a distant splash", check_every: "Every 2 rooms, 1 in 6" },
    rooms: [
      room(601, "1", "Cellar stairs", "explored", { read_aloud: "Slick stone steps drop into the dark. The air smells of brine and old smoke.", exits: "E corridor to 2", here: "Footprints in the soot: goblins, recent." }),
      room(602, "2", "Barrel store", "unexplored", { read_aloud: "Rotten barrels line the walls. One has fresh tar on its lid.", exits: "W to 1, S stairs to 5", trap: id(610), treasure: "Hidden cask: 40 gp of smuggled pepper", here: "3 goblins playing knucklebones" }),
      room(603, "3", "Shrine", "unexplored", { read_aloud: "A salt-crusted altar to a drowned god.", secrets: "DC 14 Investigation: a loose stone hides the tide key." }),
      room(605, "5", "Cistern", "unexplored", { read_aloud: "Black water fills the chamber to knee height.", here: "Drowned smuggler waits under the water" }),
    ],
    traps: [{ id: id(610), name: "Tar barrel", summary: "Lid rigged to tip boiling tar", status: "armed", fields: { trigger: "Opening the tarred barrel", effect: "DC 12 Dex save or 2d6 fire damage", disarm: "DC 13 Perception spots the wire" } }],
    map: { id: sampleMap.id, name: sampleMap.name, areas: state.areas, state },
    maps: [{ id: sampleMap.id, name: sampleMap.name }],
  };
}

let n = 700;
const fakeApi: DungeonApi = {
  setRoomState: async () => {},
  addRoom: async ({ name, key }) => ({ id: id(n++), name, summary: "", status: "unexplored", fields: { key: String(key) } }),
  setAlarm: async () => {},
  linkMap: async () => {
    const s = sampleMapState();
    return { areas: s.areas, state: s };
  },
  linkArea: async () => {},
  revealArea: async () => {},
};

export function DungeonPreview() {
  return <DungeonRun api={fakeApi} site={sampleSite()} sessionId={null} loreHref="/dev/m1/entity" mapHref="/dev/m4/map" />;
}

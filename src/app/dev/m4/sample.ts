import type { AssetRow } from "@/features/assets/api";
import type { MapRecord } from "@/features/maps/api";
import { rectPoints } from "@/features/maps/geometry";
import type { MapState } from "@/features/maps/state";

export const sampleMap: MapRecord = {
  id: "00000000-0000-4000-8000-0000000000a1",
  worldId: "00000000-0000-4000-8000-000000000001",
  name: "Mill cellars",
  parentId: null,
  kind: "battle",
  grid: { type: "square", size: 70, offsetX: 0, offsetY: 0, feet: 5 },
  tags: ["dungeon", "cellar"],
  notes: "",
  features: [],
  image: { src: "/dev/sample-battlemap.svg", width: 2100, height: 1400 },
};

const S = 70;
const c = (col: number, row: number) => ({ x: (col + 0.5) * S, y: (row + 0.5) * S });

/** Entry room and corridor revealed; goblins waiting in the next room, one hidden. */
export function sampleMapState(): MapState {
  const room = (id: string, label: string, x0: number, y0: number, x1: number, y1: number) => ({ id, label, points: rectPoints({ x: x0 * S, y: y0 * S }, { x: x1 * S, y: y1 * S }) });
  return {
    areas: [
      room("a1", "1. Cellar stairs", 2, 2, 10, 8),
      room("a2", "2. Barrel store", 13, 2, 20, 7),
      room("a3", "3. Shrine", 23, 3, 28, 11),
      room("a4", "4. Pillar hall", 3, 11, 12, 18),
      room("a5", "5. Cistern", 15, 10, 21, 18),
    ],
    drawings: [{ id: "d1", kind: "line", points: [{ x: 8.5 * S, y: 4.5 * S }, { x: 12.5 * S, y: 4.5 * S }], color: "#f2c14e" }],
    fog: {
      enabled: true,
      ops: [
        { id: "f1", op: "reveal", kind: "poly", points: rectPoints({ x: 2 * S, y: 2 * S }, { x: 10 * S, y: 8 * S }) },
        { id: "f2", op: "reveal", kind: "poly", points: rectPoints({ x: 10 * S, y: 4 * S }, { x: 13 * S, y: 6 * S }) },
        { id: "f3", op: "reveal", kind: "brush", radius: S, points: [{ x: 13.5 * S, y: 4.5 * S }, { x: 15 * S, y: 4 * S }] },
      ],
    },
    tokens: [
      { id: "t1", name: "Rook", ...c(8, 4), cells: 1, side: "pc", combatantId: "rook" },
      { id: "t2", name: "Mira", ...c(7, 5), cells: 1, side: "pc", combatantId: "mira", assetId: "p-mira" },
      { id: "t3", name: "Goblin Warrior 1", ...c(13, 4), cells: 1, side: "foe", combatantId: "g0" },
      { id: "t4", name: "Goblin Warrior 2", ...c(16, 3), cells: 1, side: "foe", combatantId: "g1" },
      { id: "t5", name: "Ogre", x: 17 * S, y: 6 * S, cells: 2, side: "foe", hidden: true },
    ],
  };
}

const asset = (n: number, name: string, kind: AssetRow["kind"], src: string | null, tags: string[], bytes: number, extra: Partial<AssetRow> = {}): AssetRow => ({
  id: `00000000-0000-4000-8000-0000000005${String(n).padStart(2, "0")}`,
  kind,
  name,
  mime: kind === "image" ? "image/webp" : kind === "audio" ? "audio/ogg" : "application/pdf",
  bytes,
  width: kind === "image" ? 2100 : null,
  height: kind === "image" ? 1400 : null,
  folder: "",
  tags,
  license: "",
  source: "",
  created_at: "2026-12-02T12:00:00Z",
  url: src,
  thumbUrl: src,
  links: [],
  ...extra,
});

export const sampleAssets: AssetRow[] = [
  asset(1, "Mill cellars 30x20", "image", "/dev/sample-battlemap.svg", ["dungeon", "cellar", "map", "30x20"], 2_400_000, { folder: "Act 1", license: "Own work" }),
  asset(2, "Ysolde Varn", "image", "/dev/portrait-ysolde.svg", ["portrait", "noble"], 84_000, { links: [{ entityId: "00000000-0000-4000-8000-000000000010", name: "Ysolde Varn", role: "portrait" }] }),
  asset(3, "Brann Kettle", "image", "/dev/portrait-brann.svg", ["portrait", "smith"], 79_000),
  asset(4, "Mira", "image", "/dev/portrait-mira.svg", ["portrait", "pc"], 81_000),
  asset(5, "Harbor rain loop", "audio", null, ["ambience", "rain", "harbor"], 3_100_000),
  asset(6, "Guild charter", "pdf", null, ["handout"], 410_000),
];

const ent = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** A world map with a few pins, a region, a route and the party (F-08.01). */
export const sampleWorldMap: MapRecord = {
  id: "00000000-0000-4000-8000-0000000000a2",
  worldId: "00000000-0000-4000-8000-000000000001",
  name: "The Shattered Coast",
  parentId: null,
  kind: "world",
  grid: { type: "none", size: 70, offsetX: 0, offsetY: 0, feet: 5, milesPer100px: 6 },
  tags: ["coast"],
  notes: "",
  image: { src: "/dev/sample-worldmap.svg", width: 2400, height: 1600 },
  features: [
    { id: "f-duskport", kind: "pin", label: "Duskport", icon: "⌂", color: "#c9a227", layer: "places", visibility: "party", at: { x: 520, y: 1120 }, entityId: ent(20), childMapId: "00000000-0000-4000-8000-0000000000a1" },
    { id: "f-mill", kind: "pin", label: "Saltmarsh Mill", icon: "♜", color: "#b23a3a", layer: "places", visibility: "party", at: { x: 1000, y: 1240 }, entityId: ent(22) },
    { id: "f-lair", kind: "pin", label: "Smugglers' cove", icon: "☠", color: "#7a3ab2", layer: "secrets", visibility: "dm", at: { x: 1880, y: 1300 } },
    { id: "f-greywood", kind: "region", label: "Greywood", color: "#2f8f6a", layer: "political", visibility: "party", points: [{ x: 1400, y: 840 }, { x: 1680, y: 830 }, { x: 1700, y: 1080 }, { x: 1420, y: 1090 }] },
    { id: "f-road", kind: "route", label: "Coast road", color: "#7a6640", layer: "travel", visibility: "party", points: [{ x: 520, y: 1120 }, { x: 760, y: 1210 }, { x: 1000, y: 1240 }] },
    { id: "f-party", kind: "party", label: "Party", color: "#3b6fd1", layer: "party", visibility: "party", at: { x: 760, y: 1210 }, trail: [{ x: 520, y: 1120 }] },
  ],
};

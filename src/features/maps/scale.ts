// How big an area a map shows, so the gallery can go from the whole world down to a room.
// Pure, so it is unit-tested.

export type MapScale = "world" | "region" | "settlement" | "building" | "room";

export const SCALES: { key: MapScale; label: string; plural: string }[] = [
  { key: "world", label: "World", plural: "World" },
  { key: "region", label: "Region", plural: "Regions" },
  { key: "settlement", label: "City, town or village", plural: "Cities, towns and villages" },
  { key: "building", label: "Building or site", plural: "Buildings and sites" },
  { key: "room", label: "Room or floor", plural: "Rooms and floors" },
];

const WORDS: [MapScale, RegExp][] = [
  ["room", /\b(room|rooms|cellar|cellars|floor|chamber|vault|crypt|hall|level|deck)\b/],
  ["building", /\b(tavern|inn|taproom|shop|temple|shrine|tower|keep|castle|manor|house|mill|building|dungeon|cave|caves|mine|ship|lair|ruin|ruins|camp|fort|ambush|road|bridge|ford|dock|docks)\b/],
  ["settlement", /\b(city|town|village|hamlet|port|harbor|harbour|capital|district|quarter|market)\b/],
  ["region", /\b(region|kingdom|province|coast|island|isles|forest|wood|woods|marsh|desert|mountains|valley|sea|realm)\b/],
  ["world", /\b(world|continent|planet|plane|globe)\b/],
];

/**
 * The map's size: the DM's own pick if set, else a guess from its name and tags, else
 * world maps count as regions and battle maps as buildings.
 */
export function mapScale(m: { kind: string; name: string; tags: string[]; scale?: string | null }): MapScale {
  if (m.scale && SCALES.some((s) => s.key === m.scale)) return m.scale as MapScale;
  const text = [m.name, ...m.tags].join(" ").toLowerCase();
  // Biggest first for world maps (a "world map of the coast" is still big), smallest first for battle maps.
  const order = m.kind === "world" ? [...WORDS].reverse() : WORDS;
  for (const [scale, re] of order) if (re.test(text)) return scale;
  return m.kind === "world" ? "region" : "building";
}

/** Maps grouped biggest area first; each group keeps the order it was given (newest first). */
export function groupByScale<T extends { kind: string; name: string; tags: string[]; scale?: string | null }>(maps: T[]) {
  return SCALES.map((s) => ({ ...s, maps: maps.filter((m) => mapScale(m) === s.key) })).filter((g) => g.maps.length);
}

/** Which entity types each worldbuilding page reads. */
export const SECTION_TYPES: Record<string, string[]> = {
  // The overview's gaps look at the whole world, so it reads every type (like health).
  "": [],
  peoples: ["culture", "language", "npc", "location"],
  pantheon: ["deity", "church", "plane"],
  rules: ["setting", "magic", "house_rule", "world_rule"],
  economy: ["setting", "shop", "treasure_table", "loot", "pc", "npc", "location", "item"],
  travel: ["journey", "downtime", "pc", "location", "culture", "random_table", "calendar"],
  tables: ["random_table", "culture", "location"],
  cosmos: ["plane", "deity"],
  sound: ["mood"],
  systems: ["setting", "pc"],
  calendar: ["calendar", "event"],
  timeline: ["calendar", "event", "location"],
  health: [],
};

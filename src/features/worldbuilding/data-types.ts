/** Which entity types each worldbuilding page reads. */
export const SECTION_TYPES: Record<string, string[]> = {
  "": ["culture", "language", "deity", "church", "magic", "house_rule", "setting", "shop", "treasure_table", "loot", "random_table", "journey", "downtime", "plane", "mood", "calendar", "event", "contradiction"],
  peoples: ["culture", "language", "npc", "location"],
  pantheon: ["deity", "church", "plane"],
  rules: ["setting", "magic", "house_rule"],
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

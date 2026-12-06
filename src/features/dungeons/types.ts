// Dungeon and site builder (F-04.06). Sites, keyed rooms and traps reuse the generic entities
// table: rooms are child entities of their site (parent_id), the room's status is its dungeon
// state, and DM-only fields go to entity_secrets. No new tables.

import type { TypeDef } from "@/features/lore/registry";

export const ROOM_STATES = ["unexplored", "explored", "cleared", "looted"] as const;
export type RoomState = (typeof ROOM_STATES)[number];

export const DUNGEON_TYPES: TypeDef[] = [
  {
    key: "site",
    label: "Site",
    plural: "Dungeons and sites",
    badge: "Si",
    scope: "world",
    statuses: ["unexplored", "active", "cleared", "abandoned"],
    summaryHint: "The site in one line: “Flooded smugglers' caves under the mill”",
    fields: [
      { key: "theme", label: "Theme and history", kind: "long", hint: "Who built it, what went wrong, what lives here now" },
      { key: "place", label: "Where it is", kind: "link", linkTypes: ["location"] },
      { key: "alarm", label: "Alarm level", kind: "clock", hint: "Fills as the party makes noise, e.g. 0/6" },
      { key: "wandering", label: "Wandering monsters", kind: "long", dm: true, hint: "One per line; the run view rolls one" },
      { key: "check_every", label: "Roll for wanderers", kind: "text", dm: true, hint: "Every 2 rooms, or each 10 minutes on a 1 in 6" },
    ],
  },
  {
    key: "room",
    label: "Room",
    plural: "Rooms",
    badge: "Rm",
    scope: "world",
    statuses: [...ROOM_STATES],
    summaryHint: "What the room is in a few words: “Flooded cistern”",
    fields: [
      { key: "key", label: "Key number", kind: "number", hint: "The number on the map" },
      { key: "read_aloud", label: "Read aloud", kind: "long", hint: "Two or three sentences the players hear" },
      { key: "exits", label: "Exits", kind: "text", hint: "N door to 2, stairs down to 7" },
      { key: "here", label: "What's here", kind: "long", dm: true, hint: "Creatures, NPCs, features" },
      { key: "trap", label: "Hazard or trap", kind: "link", linkTypes: ["trap"], dm: true },
      { key: "treasure", label: "Treasure", kind: "long", dm: true },
      { key: "secrets", label: "Secrets", kind: "long", dm: true, hint: "Hidden doors, clues, what a DC 15 check finds" },
    ],
  },
  {
    key: "trap",
    label: "Trap",
    plural: "Traps",
    badge: "Tr",
    scope: "world",
    statuses: ["armed", "sprung", "disarmed"],
    summaryHint: "The trap in a few words: “Poison needle in the lock”",
    fields: [
      { key: "trigger", label: "Trigger", kind: "text", hint: "Opening the chest without the key" },
      { key: "dc", label: "Save or check DC", kind: "number" },
      { key: "effect", label: "Effect", kind: "long", hint: "DC 13 Con save or 2d10 poison damage" },
      { key: "disarm", label: "Spot and disarm", kind: "long", hint: "DC 15 Perception spots the needle; DC 15 thieves' tools" },
      { key: "clue", label: "Clue players can notice", kind: "text" },
    ],
  },
];

/** Rooms in key order; rooms without a number go last, by name. */
export function sortRooms<T extends { name: string; fields: Record<string, string> }>(rooms: T[]): T[] {
  const k = (r: T) => (/^\d+(\.\d+)?$/.test(r.fields.key ?? "") ? Number(r.fields.key) : Infinity);
  return [...rooms].sort((a, b) => k(a) - k(b) || a.name.localeCompare(b.name));
}

/** The next free key number. */
export function nextKey(rooms: { fields: Record<string, string> }[]): number {
  return rooms.reduce((m, r) => Math.max(m, Number(r.fields.key) || 0), 0) + 1;
}

/** Map areas a room probably means: "3", "3. Cistern" or the room's name. */
export function guessArea<A extends { id: string; label: string }>(room: { name: string; fields: Record<string, string> }, areas: A[]): A | undefined {
  const key = room.fields.key?.trim();
  const name = room.name.trim().toLowerCase();
  return (
    (key ? areas.find((a) => new RegExp(`^\\s*#?${key.replace(".", "\\.")}(\\b|\\.|:|\\))`).test(a.label)) : undefined) ??
    areas.find((a) => a.label.trim().toLowerCase() === name) ??
    areas.find((a) => name && a.label.toLowerCase().includes(name))
  );
}

/** Rolls one line of a wandering-monster list. */
export function rollWanderer(text: string, rand: () => number = Math.random): { line: string; roll: number; of: number } | null {
  const lines = text.split("\n").map((l) => l.replace(/^\s*(\d+[.)]|[-*])\s*/, "").trim()).filter(Boolean);
  if (!lines.length) return null;
  const i = Math.floor(rand() * lines.length);
  return { line: lines[i], roll: i + 1, of: lines.length };
}

/** Bumps a clock string "2/6" by delta, within 0..total. */
export function bumpClock(v: string | undefined, delta: number, total = 6): string {
  const m = (v ?? "").match(/^(\d+)\/(\d+)$/);
  const t = m ? Number(m[2]) : total;
  const f = Math.min(t, Math.max(0, (m ? Number(m[1]) : 0) + delta));
  return `${f}/${t}`;
}

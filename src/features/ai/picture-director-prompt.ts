// The picture director's words (picture-director.ts), kept pure so they are unit-tested.

import { clip } from "./brief";
import type { PictureShape } from "./config";
import type { SourceEntity } from "./retrieve";

/** How each shape should be composed, in words the director passes on. */
export const DIRECTOR_FRAMING: Record<PictureShape, string> = {
  portrait: "a square head-and-shoulders portrait (for an object or a creature with no shoulders, the whole thing), one subject, plain background",
  body: "a square picture of the whole figure from head to feet, one subject, simple background",
  scene: "a very wide 3:1 landscape banner. Put the main subject in the middle band, horizon in the upper third; a little of the top and bottom edges gets trimmed",
  map: "a top-down battle map seen from directly above: describe the layout of ground, walls, water, cover and paths",
};

export const DIRECTOR_SYSTEM = `You are the art director for a tabletop roleplaying campaign. Write the description that a text-to-image model will paint.

The image model knows nothing about this world and can't use names. Turn every proper name into what it looks like.

Rules:
- Show what the subject is FOR, so a player understands it at a glance. Think about how it works in the world before you describe it. A lighthouse stands exposed at the water's edge, with open sea in front where ships approach and nothing blocking its light. A bridge spans the gap it crosses. A city gate faces its road. A smugglers' cove hides from the open sea. A shrine shows who worships there.
- Stay true to the notes: where it is, what it stands on or next to, its size, materials, age, condition, climate, weather and time of day. Only add buildings, people or features the notes suggest, and never ones that would contradict them or hide the subject.
- Never show anything secret. Players may see this picture.
- Spell out what everyone knows about any fantasy race, creature, monster, kind of place or object in it, because the image model doesn't know fantasy: a tiefling's red skin, large curved horns and long thin tail; a beholder's floating round body, one huge eye and eye-stalks; a dwarven hall carved from living stone. The notes win where they say otherwise.
- One clear main subject, composed for the frame you're given.
- Concrete things you can see, plus light and atmosphere. 40 to 90 words, one paragraph.
- No names, no writing or lettering, no camera or art-style words (the app adds the painting style).

Also give the campaign's mood in 2 to 6 words, from its tone and themes.`;

/** The request the director reads: the DM's words, the entry, nearby notes and how to frame it. */
export function directorPrompt(input: { request: string; shape: PictureShape; entry?: string; related?: string }): string {
  return [
    `<dm_request>\n${clip(input.request, 300)}\n</dm_request>`,
    input.entry ? `<entry>\n${input.entry}\n</entry>` : "",
    input.related ? `<related_notes>\n${input.related}\n</related_notes>` : "",
    `Frame: ${DIRECTOR_FRAMING[input.shape]}.`,
    input.entry
      ? "Describe the entry's subject as the DM asked. Use the related notes for where it is and what surrounds it."
      : "Describe what the DM asked for. Use the campaign brief for the world's look and tone.",
  ].filter(Boolean).join("\n\n");
}

/** An entry with its DM-only parts removed, so nothing secret reaches a picture players may see. */
export function playerSafe(e: SourceEntity): SourceEntity {
  return { ...e, secret: "", dmFields: {} };
}

const SEEN_BY_PLAYERS = new Set(["party", "players", "public"]);
const UUID_IN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/**
 * The entries that say where a subject is and what surrounds it, closest first: its parent place,
 * places whose names hold each other's ("Lanternrock" for "Lanternrock Lighthouse"), entries it
 * links to, then entries that link to it. Keyword search alone missed the rock island the lighthouse
 * stands on (a DM-only entry in the sample world).
 */
export function neighbors(all: SourceEntity[], found: SourceEntity, parentId: string | null, max = 6): SourceEntity[] {
  const byId = new Map(all.map((e) => [e.id, e]));
  const low = found.name.toLowerCase();
  const nameLinked = all.filter((e) => {
    const n = e.name.toLowerCase();
    return e.id !== found.id && n.length >= 4 && (low.includes(n) || n.includes(low));
  });
  const own = `${found.md} ${Object.values(found.fields).join(" ")}`;
  const links = [...new Set(own.match(UUID_IN) ?? [])].map((id) => byId.get(id)).filter((e): e is SourceEntity => !!e);
  const placesFirst = (l: SourceEntity[]) => [...l.filter((e) => e.type === "location"), ...l.filter((e) => e.type !== "location")];
  const linkedFrom = all.filter((e) => e.id !== found.id && `${e.md} ${Object.values(e.fields).join(" ")}`.includes(found.id));
  const parent = parentId ? byId.get(parentId) : undefined;
  const out: SourceEntity[] = [];
  // Where it physically is (parent, name-linked place) counts even when that entry is DM-only: its
  // secrets are stripped before it is sent. Other links must be ones the players can see.
  const physical = new Set([...(parent ? [parent.id] : []), ...nameLinked.filter((e) => e.type === "location").map((e) => e.id)]);
  for (const e of [...(parent ? [parent] : []), ...nameLinked, ...placesFirst(links), ...placesFirst(linkedFrom)]) {
    if (e.id === found.id || out.some((o) => o.id === e.id) || (!physical.has(e.id) && !SEEN_BY_PLAYERS.has(e.visibility))) continue;
    out.push(e);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * The entries the picture brief is built from: only ones the players can see, DM-only parts stripped,
 * plus the campaign guide and setting (the DM's tone and look, which say nothing secret about the plot).
 */
export function briefEntities(all: SourceEntity[]): SourceEntity[] {
  return all.filter((e) => SEEN_BY_PLAYERS.has(e.visibility) || e.type === "campaign_guide" || e.type === "setting").map(playerSafe);
}

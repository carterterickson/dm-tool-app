// The job and request for "Draft sections and map" (scene-ai.ts). Pure, so it is unit-tested.

import { AREA_KINDS, GROUNDS, MAP_H, MAP_W, THING_KINDS } from "./scene";

export type ScenePromptInput = {
  name: string;
  summary: string;
  /** What the block already says, label → text. */
  known: Record<string, string>;
  /** NPC and creature names from the campaign's wiki, so cards use the exact names. */
  people: string[];
  related: string;
};

export function scenePrompt(p: ScenePromptInput): { system: string; prompt: string } {
  const system = `The DM is prepping one block (a scene) of tonight's session and wants it laid out like a scene they can run from: a small top-down map of the place, and 2 to 4 sections the party moves through.
- Sections are areas of this one place (the pier, the stall, the back room), in the order the party is likely to reach them. Name each in 2 to 4 words.
- "seen" is what the DM describes when the party arrives in that section: only what the players can see, hear and smell, 1 to 3 sentences, second person or plain description. Never put a secret, a DC, or anything hidden in "seen".
- "things" are the NPCs, creatures and objects that matter in that section, 0 to 3 each. "who": who they are or what it looks like, safe to say out loud. "voice": for NPCs only, a few words. "lines": for NPCs only, 1 to 3 short lines in their voice. "dm": the DM-only truth: what they know, what it takes to make them talk, what a check finds (with its DC), what it does.
- Keep everything consistent with what the block already says and with the campaign brief. Use people from the campaign by their exact names.
- The map is ${MAP_W} wide and ${MAP_H} tall, top-down, in map units; x goes right, y goes down. Every feature has its centre (x, y), width w, height h and rotation r in degrees.
- Area kinds (filled shapes): ${AREA_KINDS.join(", ")}. Thing kinds (drawn as what they are): ${THING_KINDS.join(", ")}. Use 10 to 30 features. Sizes: a tree about 14, a barrel 5, a table 12 by 7, a market stall 16 by 11, a building 30 to 50 by 20 to 30, a pier 10 to 14 wide.
- Lay the map out so it matches the sections and the read-aloud: put each section's spot (x, y) on the area it names, a little apart from the others, and each thing's "at" where it stands. Keep features inside the map and don't stack things on top of each other.
- Ground is one of: ${GROUNDS.join(", ")}.`;
  const known = Object.entries(p.known).filter(([, v]) => v.trim());
  const prompt = [
    p.related ? `<related_notes>\n${p.related}\n</related_notes>` : "",
    p.people.length ? `<campaign_people>\n${p.people.slice(0, 60).join(", ")}\n</campaign_people>` : "",
    `<block>\nName: ${p.name.trim() || "(not named yet)"}${p.summary.trim() ? `\nOne line: ${p.summary.trim()}` : ""}${known.length ? `\n${known.map(([k, v]) => `${k}: ${v.trim()}`).join("\n")}` : ""}\n</block>`,
    "Return the ground, the sections with their spots and things, and the map features.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, prompt };
}

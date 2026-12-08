// Scene maps and sections for the Saltmarch sample's session 4 blocks (#400), so Run shows
// scene-like blocks out of the box. Coordinates are in the 240 × 100 map space (see blocks/scene.ts).

import type { Feature, FeatureKind, Scene } from "@/features/blocks/scene";

const f = (k: FeatureKind, x: number, y: number, w: number, h: number, r = 0): Feature => ({ k, x, y, w, h, r });

const pell: Scene = {
  ground: "stone",
  features: [
    f("water", 120, 89, 240, 24),
    f("road", 120, 52, 240, 12),
    f("pier", 62, 71, 112, 10),
    f("building", 30, 14, 44, 22), f("building", 86, 12, 40, 20), f("building", 150, 13, 46, 22), f("building", 212, 14, 44, 24),
    f("boat", 30, 84, 16, 6, 10), f("boat", 76, 85, 16, 6, -8), f("boat", 104, 82, 14, 5, 4),
    f("stall", 120, 38, 18, 11), f("barrel", 108, 41, 5, 5), f("barrel", 107, 35, 5, 5), f("fire", 132, 44, 5, 5),
    f("stall", 186, 33, 18, 11), f("table", 190, 45, 10, 6), f("chair", 184, 45, 4, 4), f("chair", 196, 45, 4, 4),
    f("lantern", 95, 57, 3, 3), f("lantern", 150, 57, 3, 3), f("lantern", 205, 57, 3, 3),
    f("crate", 168, 66, 6, 6), f("crate", 175, 68, 6, 6, 15), f("barrel", 160, 68, 5, 5),
  ],
  sections: [
    {
      name: "The long pier", x: 44, y: 66,
      seen: "Wet planks run out into the fog. Small skiffs knock against the posts, and gulls fight over fish heads on the boards. At the land end, lanterns hang over a row of market stalls.",
      things: [
        { kind: "object", name: "Tied-up skiffs", who: "Small fishing boats with nets piled in the bows, rocking on the swell.", lines: [], dm: "Perception 12: one mooring line was cut clean, not frayed. Someone cast off in a hurry and never came back for the rope.", at: [90, 77] },
      ],
    },
    {
      name: "Pell's eel stall", x: 120, y: 26,
      seen: "A barrel of live eels, a gutting board black with use, and a brazier the old man warms his hands over. His knife never stops. He does not look up.",
      things: [
        { kind: "npc", name: "Old Pell", who: "Fishmonger and town gossip. Seventy if a day, missing two fingers, eyes that miss nothing. Wants to stay out of trouble.", voice: "Wheezy, calls everyone \"lad\"", lines: ["I was asleep by sundown, same as every night.", "Buy an eel or move along, lad.", "Two of 'em. Green coats. Rowed out like the devil was behind 'em."], dm: "Saw two men in Fenmoor livery row out to Lanternrock at dusk. Cracks if shown the cut valve, or promised his name stays out of it.", at: [120, 47] },
        { kind: "object", name: "Scrap of sea-green cloth", who: "A torn strip of good wool, caught under the gutting board.", lines: [], dm: "Investigation 13 to notice. Fenmoor livery colour: someone from the manor stood here recently.", at: [112, 30] },
      ],
    },
    {
      name: "The cider stall", x: 205, y: 34,
      seen: "Hot cider steams in clay cups. Two broad men in sea-green coats lean on the counter and watch you over the rims.",
      things: [
        { kind: "npc", name: "Hask and Morrow", who: "Fenmoor house guards, off duty. Big, bored, and paid to notice things.", voice: "Slow, amused, a little too friendly", lines: ["Long way from home, aren't you?", "Pell talks a lot of nonsense. Wouldn't listen to him."], dm: "If the party leans on Pell, Morrow slips away toward the manor. Hask stays, and starts a fight if pushed.", at: [190, 39] },
      ],
    },
  ],
};

const tide: Scene = {
  ground: "sand",
  features: [
    f("water", 60, 82, 140, 40), f("water", 150, 18, 200, 36), f("water", 200, 80, 120, 44),
    f("road", 105, 58, 190, 9, -14),
    f("wall", 112, 40, 46, 3, -14), f("rubble", 118, 36, 14, 8),
    f("rock", 40, 40, 10, 7), f("rock", 168, 68, 9, 6), f("rock", 178, 72, 6, 5),
    f("building", 214, 30, 22, 22), f("lantern", 214, 30, 5, 5), f("door", 214, 43, 6, 3),
    f("boat", 160, 14, 20, 7, 20), f("pillar", 22, 70, 4, 4),
  ],
  sections: [
    {
      name: "The causeway", x: 22, y: 82,
      seen: "A stone causeway runs out across the sand toward the lighthouse. Seawater is already lapping over its edges. A tarred post stands at the start.",
      things: [
        { kind: "object", name: "Tide marker post", who: "A tarred post with notches cut into it. The water is at the third notch.", lines: [], dm: "The water rises a notch every round. At the sixth notch the causeway is underwater.", at: [22, 66] },
      ],
    },
    {
      name: "The broken sea wall", x: 112, y: 50,
      seen: "Halfway out, an old sea wall cuts across, slick with green weed. Past it, a ten-foot drop to the wet rocks.",
      things: [
        { kind: "object", name: "The broken sea wall", who: "A shortcut: half the distance, slick weed and a ten-foot drop.", lines: [], dm: "Athletics or Acrobatics 13. A failure costs a round and 1d6 bludgeoning." },
      ],
    },
    {
      name: "Lanternrock door", x: 214, y: 56,
      seen: "The lighthouse rises from a knuckle of black rock. Its door hangs open, and stairs spiral up into the dark.",
      things: [
        { kind: "creature", name: "Fenmoor's rowers", who: "Four men pulling hard in a longboat, the current behind them.", voice: "Grunts and curses", lines: ["Pull, damn you! Pull!"], dm: "They land one round after the party unless someone slows them down.", at: [160, 22] },
      ],
    },
  ],
};

const chapel: Scene = {
  ground: "cave",
  features: [
    f("floor", 120, 50, 224, 88),
    f("water", 112, 50, 156, 56),
    f("pew", 70, 32, 22, 4), f("pew", 70, 40, 22, 4), f("pew", 110, 32, 22, 4), f("pew", 110, 40, 22, 4),
    f("pew", 70, 62, 22, 4), f("pew", 70, 70, 22, 4), f("pew", 110, 62, 22, 4), f("pew", 110, 70, 22, 4),
    f("pillar", 50, 18, 7, 7), f("pillar", 100, 18, 7, 7), f("pillar", 150, 18, 7, 7), f("pillar", 50, 82, 7, 7), f("pillar", 100, 82, 7, 7), f("pillar", 150, 82, 7, 7),
    f("altar", 212, 50, 10, 22, 0), f("lantern", 212, 38, 3, 3), f("lantern", 212, 62, 3, 3), f("stairs", 214, 14, 12, 10),
    f("door", 10, 50, 12, 3, 90), f("bones", 150, 66, 9, 6), f("bones", 40, 28, 8, 5),
  ],
  sections: [
    {
      name: "The doorway", x: 24, y: 50,
      seen: "The chapel door hangs off one hinge. Black water fills the nave from wall to wall, still as glass. Frogs sing somewhere in the dark.",
      things: [
        { kind: "object", name: "Swollen door", who: "Warped with damp, hanging off one hinge. It groans if moved.", lines: [], dm: "When anyone steps into the water, the frogs stop singing. That is the tip-off: the ghouls are moving." },
      ],
    },
    {
      name: "The flooded nave", x: 90, y: 51,
      seen: "Rows of pews stick up out of the water like ribs. The water is knee-deep and cold, and you can't see the floor.",
      things: [
        { kind: "creature", name: "Ghouls (4)", who: "Pale, hairless, and fast. They wait under the black water between the pews.", lines: [], dm: "They grab ankles and drag targets under (Strength save 12 or restrained). They fight to keep anyone from the altar.", at: [128, 56] },
      ],
    },
    {
      name: "The altar", x: 196, y: 50,
      seen: "A stone altar stands above the waterline, two candle stubs still burning on it. Stairs climb into the bell tower behind it.",
      things: [
        { kind: "object", name: "Bell-rope key", who: "An iron key on a loop of frayed bell-rope, lying on the altar cloth.", lines: [], dm: "Opens the bell tower. Ringing the bell drives the ghouls off for 1 minute.", at: [212, 50] },
      ],
    },
  ],
};

/** Session 4's scenes by block ref. */
export const SAMPLE_SCENES: Record<string, Scene> = { "block-pell": pell, "block-tide": tide, "block-chapel": chapel };

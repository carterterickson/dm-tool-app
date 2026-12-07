// Brainstorm option kinds and refinements (F-11.02). Pure, so it is unit-tested.

export const KINDS = {
  npc: {
    label: "NPC",
    type: "npc",
    ask: "an NPC",
    spec: "Title: their name (fits the naming samples). Summary: who they are and what they want right now, in one sentence. Details, as short labeled lines: Look (one striking detail a player would remember). Wants (concrete, now, with a reason). Ties (an existing faction, place or NPC by name, and which PC's goal, obstacle or struggle they touch). Secret (one thing they hide that would change how the party sees them). Voice (how they talk plus one mannerism). First line (what they say when they meet the party, in their voice).",
  },
  place: {
    label: "Place",
    type: "location",
    ask: "a place",
    spec: "Title: its name. Summary: what it is and why the party would go there, in one sentence. Details: Senses (one sight, one sound, one smell, each specific). Who's here (people or creatures, existing ones by name where they fit). Read aloud (at most 3 spoken sentences, ending on something to react to). Hidden (what careful players can find, and what it leads to). Trouble (what goes wrong here if the party lingers).",
  },
  hook: {
    label: "Plot hook",
    type: "thread",
    ask: "a plot hook",
    spec: "Title: the hook as an open question the players would ask. Summary: how it reaches the party, in one sentence. Details: Who brings it (an existing NPC or faction by name if one fits). Which PC it pulls on and why (goal, obstacle or struggle). What's really going on (one or two sentences). If they ignore it (what gets worse, and when). First scene (where it starts).",
  },
  twist: {
    label: "Twist",
    type: "secret",
    ask: "a twist",
    spec: "Title: the twist in a few words. Summary: the truth, in one sentence, recasting something already established (name it). Details: What players believe now. Three clues that point to it, each findable in a different place or from a different person. Reveal moment (when and how it could land). Fallout (what changes for a PC or faction once it's out).",
  },
  motive: {
    label: "Villain motive",
    type: "lore",
    ask: "a villain's motive",
    spec: "Title: the villain (existing by name if one fits) and their motive in a few words. Summary: what they want and why, in one sentence a sympathetic listener could understand. Details: The wound (what happened to make them this way). The line they won't cross, and the one they will. Their next move if nobody stops them. Where they collide with a PC's goal or struggle. What could turn them.",
  },
  room: {
    label: "Dungeon room",
    type: "location",
    ask: "a dungeon room",
    spec: "Title: the room's name. Summary: what it is and what makes it dangerous or interesting, in one sentence. Details: Read aloud (at most 3 spoken sentences). What's here (creatures, objects, features the party can use). Hazard (trigger, warning sign, effect in the game's terms). Secret (how to find it, what it is). Exits (each with where it leads).",
  },
  puzzle: {
    label: "Puzzle",
    type: "lore",
    ask: "a puzzle",
    spec: "Title: the puzzle's name. Summary: what the players see and must do, in one sentence. Details: Setup (what's in front of them, read-aloud style). Solution (exact). Hint 1, Hint 2, Hint 3 (each more direct, the last nearly gives it away). Fail forward (what happens if they brute-force it or give up, so the story keeps moving). Why it belongs here (its tie to the world's lore).",
  },
  names: {
    label: "Name list",
    type: "lore",
    ask: "a themed name list",
    spec: "Title: the theme. Summary: who or what these names are for. Details: eight names, one per line, each with two to six words on who could carry it. They must sound like the naming samples and the culture they belong to, and none may match an existing name.",
  },
  rumor: {
    label: "Rumor",
    type: "lore",
    ask: "a rumor",
    spec: "Title: the rumor as someone would say it in a tavern, in quotes. Summary: True, False or Half-true, and the real story in one sentence. Details: Who spreads it and why. Where the party hears it. What it points to (an existing thread, place or NPC by name). What following it leads to.",
  },
  flavor: {
    label: "Flavor text",
    type: "lore",
    ask: "flavor text",
    spec: "Title: what it describes. Summary: the mood in a few words. Details: two to four spoken sentences of read-aloud description in the campaign's tone, concrete and sensory, ending on something the players can react to.",
  },
} as const;
export type Kind = keyof typeof KINDS;
export const KIND_KEYS = Object.keys(KINDS) as Kind[];

export const STYLES = {
  more: "more like option #N, keeping what makes it work",
  weirder: "weirder and more surprising",
  darker: "darker and higher stakes",
  lighter: "lighter, warmer or funnier",
  simpler: "simpler, easier to run at the table",
  pc: "tied directly to the player character named",
} as const;
export type Style = keyof typeof STYLES;

export type Option = { title: string; summary: string; details: string };

/** The refinement line for a follow-up request. */
export function refineLine(style: Style, opts: { n?: number; pc?: string }) {
  if (style === "more") return `Give new options ${STYLES.more.replace("#N", `#${opts.n ?? 1}`)}.`;
  if (style === "pc") return `Give new options ${STYLES.pc}: ${opts.pc || "a PC of your choice"}.`;
  return `Give new options that are ${STYLES[style]}.`;
}

/** What a saved option looks like in the approval inbox. */
export function proposalFrom(o: Option, kind: Kind, prompt: string) {
  const body = [o.summary.trim(), o.details.trim()].filter(Boolean).join("\n\n").slice(0, 20000) || o.title;
  return {
    entity_type: KINDS[kind].type,
    name: o.title.trim().slice(0, 200) || KINDS[kind].label,
    body,
    cite: `AI brainstorm (${KINDS[kind].label})${prompt ? `: ${prompt}` : ""}`.slice(0, 500),
  };
}

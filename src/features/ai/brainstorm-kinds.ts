// Brainstorm option kinds and refinements (F-11.02). Pure, so it is unit-tested.

export const KINDS = {
  npc: { label: "NPC", type: "npc", ask: "an NPC: name, look, what they want, and a secret" },
  place: { label: "Place", type: "location", ask: "a place: name, three sensory details, and what's hidden there" },
  hook: { label: "Plot hook", type: "thread", ask: "a plot hook that pulls the party in, tied to people or places already in the world" },
  twist: { label: "Twist", type: "secret", ask: "a twist that recontextualizes something already established" },
  motive: { label: "Villain motive", type: "lore", ask: "a villain's motive: what they want, why, and what they'd sacrifice" },
  room: { label: "Dungeon room", type: "location", ask: "a dungeon room: read-aloud line, what's here, a hazard, a secret, exits" },
  puzzle: { label: "Puzzle", type: "lore", ask: "a puzzle: what the players see, the solution, and three escalating hints" },
  names: { label: "Name list", type: "lore", ask: "a themed list of eight names that fit the world's cultures" },
  rumor: { label: "Rumor", type: "lore", ask: "a rumor the party could overhear, with whether it's true, false or half-true" },
  flavor: { label: "Flavor text", type: "lore", ask: "two to four sentences of read-aloud description" },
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

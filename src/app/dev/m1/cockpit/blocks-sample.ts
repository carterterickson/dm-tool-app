import type { BlockApi, RunData } from "@/features/cockpit/block-run";
import type { RunBlock } from "@/features/cockpit/run-blocks";
import { id } from "../sample";

const m = (n: number, name: string) => `@[${name}](${id(n)})`;

/** Tonight's blocks for the Run preview (Stage 4), in the sample world's voice. */
export const sampleBlocks: RunBlock[] = [
  {
    id: id(200),
    name: "Ashes at the mill",
    summary: "The party picks through the burned mill at dawn.",
    type: "investigate",
    variant: "crime scene",
    job: "hook",
    fields: {
      goal: "Find out who set the fire",
      tension: "The Tide Guild's men arrive in 10 minutes to 'clean up'",
      cast: `${m(11, "Brann Kettle")}, two guild thugs`,
      read_aloud: "Grey smoke still curls from the mill's blackened ribs. The tide wheel creaks in the shallows, half its paddles burned to stumps. Somewhere under the ash, something glints.",
      npc_lines: `${m(11, "Brann Kettle")}: I saw lamplight here before the fire. Lamplight, I swear it.\nGuild thug: Move along. Nothing to see but ashes.`,
      secret: `A scorched ledger page names ${m(30, "The Tide Guild")}'s hidden payments. ${m(10, "Ysolde Varn")}'s boots smell of lamp oil.`,
      outcomes: "They find the ledger page → Lean on the harbormaster\nThe thugs run them off → Chase through the fish market\nThey hide and watch the thugs",
      reward: "Scorched ledger page",
      look_closer: "Perception 12: lamp-oil footprints lead down to the water. Investigation 14: the mill door was barred from the outside.",
      leads: "@[Mara Vey](npc-mara): \"Whoever did this rowed in from the Tide Guild docks.\"\nSmell: lamp oil, thick on the wet boards\nEvent: a Tide Guild bell rings across the water, twice",
      stall: "A Tide Guild skiff noses out of the fog, lanterns shuttered\nThe mill wheel groans and starts to turn on its own",
      investigate_crime_scene_clues: "Lamp-oil footprints; a ledger page; the mill door barred from outside",
      scene_music: "tense",
      scene_sound: "https://tabletopaudio.com/download.php?downld_file=1_Swamp.mp3",
      scene_picture: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=1200",
    },
  },
  {
    id: id(201),
    name: "Lean on the harbormaster",
    summary: "A tense talk in Ysolde's office over the water.",
    type: "talk",
    variant: "interrogate",
    job: "reveal",
    fields: {
      goal: "Get Ysolde to admit what she knows",
      cast: m(10, "Ysolde Varn"),
      read_aloud: "The harbormaster's office smells of tar and cold tea. Ysolde Varn does not sit, and she does not offer you a chair.",
      npc_lines: `${m(10, "Ysolde Varn")}: Papers first, then excuses.\n${m(10, "Ysolde Varn")}: The guild pays its debts. Eventually.`,
      secret: `${m(10, "Ysolde Varn")} set the fire to hide the guild's ledger.`,
      outcomes: "She cracks and confesses\nShe calls the watch → Chase through the fish market\nThey bribe her for a name",
    },
  },
  {
    id: id(202),
    name: "Chase through the fish market",
    summary: "A guild runner bolts with the evidence.",
    type: "chase",
    variant: "pursue",
    job: "obstacle",
    fields: { read_aloud: "Baskets of eels go flying as the runner vaults a stall.", outcomes: "They catch the runner\nThe runner escapes into the fog", foes: "1 × Spy — runs, never fights" },
  },
  {
    id: id(203),
    name: "Marrow's lantern in the reeds",
    summary: "A light in the marsh where nobody should be.",
    type: "story moment",
    variant: "reveal",
    job: "showdown",
    fields: { read_aloud: "A single lantern swings in the reeds, far out where the marsh drinks the sea.", secret: `${m(12, "Captain Marrow")} is alive and hiding in the marsh.` },
  },
  {
    id: id(204),
    name: "Smugglers' toll on the causeway",
    summary: "Spare: masked smugglers demand a toll.",
    type: "fight",
    variant: "ambush",
    job: "obstacle",
    fields: { read_aloud: "Three figures in eel-skin masks step onto the causeway.", foes: "3 × Bandit" },
  },
];

export const sampleRun: RunData = {
  blocks: sampleBlocks,
  plan: {
    order: [id(200), id(201), id(202), id(203)],
    spares: [id(204)],
    reveals: [{ blockId: id(200), secretId: id(70), text: "Ysolde set the fire to hide the guild's ledger" }],
  },
  taps: [],
  reskins: {},
  aiReady: true,
};

const idea = (title: string, say: string, ties: string) => ({ title, say, ties });

/** In-memory block actions for the preview: AI answers are canned. */
export const fakeBlockApi: BlockApi = {
  saveTap: async (i) => {
    const tap = { blockId: i.blockId, outcome: i.outcome, at: new Date().toISOString(), ...(i.note ? { note: i.note } : {}) };
    return { tap, event: { id: `tap${Date.now()}`, kind: "moment", text: `@[${i.blockName}](${i.blockId}): ${i.outcome}`, entity_id: i.blockId, created_at: tap.at } };
  },
  noteTap: async () => [],
  swapSpare: async (i) => ({
    order: (() => {
      const o = sampleRun.plan.order.filter((x) => x !== i.spareId);
      o.splice((i.currentId ? o.indexOf(i.currentId) : -1) + 1, 0, i.spareId);
      return o;
    })(),
    spares: sampleRun.plan.spares.filter((x) => x !== i.spareId),
  }),
  saveReskin: async () => ({}),
  revealToPlayers: async (i) => ({ event: { id: `rev${Date.now()}`, kind: "reveal", text: "Showed it to the players", entity_id: i.entityId, created_at: new Date().toISOString() }, players: 4, name: "entry" }),
  offScriptIdeas: async () => ({
    ok: true,
    cost: 0,
    ideas: [
      idea("The fire spreads", "Flames leap to the next warehouse; Brann shouts for buckets and blames the party loudly.", "Brann Kettle"),
      idea("Guild sees an opening", "Two Tide Guild men pull the party aside: 'Nice work. The harbormaster will want to thank you.'", "The Tide Guild"),
      idea("The ledger burns", "In the smoke, a half-burned page drifts out: a payment to Captain Marrow.", "Captain Marrow is alive"),
    ],
  }),
  twistIdeas: async () => ({
    ok: true,
    cost: 0,
    ideas: [
      idea("Lamp oil on her boots", "As Ysolde passes, Tamsin smells lamp oil on her boots.", "Ysolde set the fire"),
      idea("A light in the marsh", "Out past the reeds, a single lantern swings where no one should be.", "Captain Marrow is alive"),
      idea("Mira's patron stirs", "Mira's shadow moves a heartbeat after she does.", "Mira's patron is watching"),
    ],
  }),
  readAloudNow: async () => ({ ok: true, cost: 0, text: "Fog hangs over the causeway. Water slaps the stones on both sides, and somewhere ahead a bell rings once. Fresh boot prints lead off into the reeds." }),
  reskinSpare: async () => ({ ok: true, cost: 0, reskin: { name: "Guild toll at the mill gate", read_aloud: "Three guild men in tar-black coats block the mill gate, clubs resting on their shoulders.", npc_lines: "Guild thug: Toll's gone up. Fire tax." } }),
};

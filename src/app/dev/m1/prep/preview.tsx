"use client";

import { StartSession } from "@/features/cockpit/end-session";
import { PrepMenu } from "@/features/sessions/prep-menu";
import { PrepSheet } from "@/features/sessions/prep-sheet";
import type { PlanData } from "@/features/sessions/prep-plan";
import type { Prep } from "@/features/sessions/prep";
import type { PrepReference, Suggest } from "@/features/sessions/prep-sheet";
import type { NpcCardAiCall } from "@/features/sessions/npc-card-builder";
import type { NpcOption } from "@/features/sessions/npc-cards";
import type { PrepBlock } from "@/features/blocks/catalog";
import { id, index, S, W } from "../sample";

/** Stand-in for AI Suggest: canned options per step, a different batch when refined. */
const fakeSuggest: Suggest = async ({ step, style }) => {
  await new Promise((r) => setTimeout(r, 150));
  const batch = style ? "Another" : "A";
  return {
    ok: true,
    options: [
      { text: `${batch} ${step.title.toLowerCase()} idea: @[Ysolde Varn](${id(10)}) wants the ledger back before the Guild sees it.`, why: "Ties to: Ysolde Varn, the missing ledger" },
      { text: `${batch} ${step.title.toLowerCase()} idea: the harbor bell rings by itself the night before a death.`, why: "Ties to: Mira's patron" },
      { text: `${batch} ${step.title.toLowerCase()} idea: the Tide Guild pays the marsh folk to hide Captain Marrow.`, why: "Ties to: Captain Marrow, Tide Guild" },
    ],
  };
};

const npc = (n: number, name: string, summary: string, reasons: string[], f: Partial<NpcOption> = {}): NpcOption => ({
  id: id(n), name, summary, want: "", yes: "", no: "", voice: "", reasons, score: reasons.length, ...f,
});
/** NPCs as the prep page ranks them: suggested first, with why. */
const npcs: NpcOption[] = [
  npc(10, "Ysolde Varn", "Harbormaster of Duskport. Owes the Tide Guild.", ["In last session (4)", "In your plans: The missing ledger", "Big part of the story (9 mentions)"], {
    want: "The ledger back before the Guild sees it",
    voice: "Clipped and precise; never sits down",
  }),
  npc(12, "Captain Marrow", "Smuggler captain with a debt to settle", ["In your plans: Smoke over the mill"]),
  npc(11, "Brann Kettle", "Innkeeper of the Drowned Eel, hears everything", []),
];

/** Stand-in for the NPC card's AI. */
const fakeNpcAi: NpcCardAiCall = async ({ part, name }) => {
  await new Promise((r) => setTimeout(r, 150));
  return part === "about"
    ? { ok: true, part, want: `${name} wants the Tide Guild off the docks.`, yes: "you bring proof against the Guild", no: "you're seen with Guild men", voice: "Low and even; turns a coin over and over" }
    : { ok: true, part, opening: "\"Close the door. The Guild has ears in this town.\"", replies: "If they threaten: \"I've buried braver.\"\nIf they lie: \"Try again.\"\nIf they help: \"Then we're even.\"", moment: "\"I sold the harbor to save it. Judge me after.\"" };
};

const block = (n: number, name: string, summary: string, type: string, variant: string, job: string, fields: Record<string, string> = {}): PrepBlock => ({
  id: id(n), name, summary, type, variant, job, source: "world", href: "/dev/m1/blocks", fields: { block_type: type, variant, job, ...fields },
});
/** The world's blocks as the prep page loads them: fields included, some already deepened. */
const blocks: PrepBlock[] = [
  block(70, "Fire at the Drowned Eel", "The inn is burning as the party docks.", "fight", "rescue", "hook", {
    read_aloud: "Bells clang across the harbor. Smoke pours from the Drowned Eel, and someone is hammering on a shuttered upstairs window.",
    tension: "The roof goes in three rounds",
  }),
  block(71, "Squeeze Old Pell", "Pell saw who rowed out to the rock.", "talk", "interrogate", "reveal", { secret: "Fenmoor's men cut the lamp valve." }),
  block(72, "Race the tide to Lanternrock", "The causeway floods in minutes.", "chase", "race", "obstacle"),
  block(73, "Smoke over the mill", "Goblin scavengers pick through the burned mill.", "explore", "ruin", "obstacle"),
  block(74, "Ghouls rise in the nave", "Pale hands break the water between the pews.", "fight", "ambush", "showdown"),
  block(75, "The harbor bell rings alone", "Mira's patron speaks through the bell.", "story moment", "vision", "breather"),
];

/** Stand-in for field AI: three options shaped by the field asked for. */
const fakeField: NonNullable<PlanData["fake"]>["suggest"] = async (i) => {
  await new Promise((r) => setTimeout(r, 150));
  if (i.count === 1)
    return {
      ok: true,
      options: Object.fromEntries(
        i.ask.map((x) => [
          x.key,
          x.label.startsWith("Rewards: ")
            ? [`${x.key} prize from ${i.name} | Found: in the back room | Else: on the harbor master`]
            : [`${x.label.split(":")[0]} for ${i.name}.`],
        ]),
      ),
    };
  const a = i.ask[0];
  const opts =
    a.key === "look_closer"
      ? ["Perception DC 13: Lamp oil pooled under the back stair, though no lamp was lit.", "Investigation DC 15: The shutter bar was sawn through from outside.", "Insight DC 12: The cook keeps glancing at the cellar door."]
      : a.key === "reward"
        ? ["A brass lamp key stamped with the Fenmoor crest", "25 gp in mixed coin, wrapped in a Tide Guild handbill", "Brann Kettle owes them a room and a hot meal, any night"]
        : [`${a.label}: first idea for ${i.name}.`, `${a.label}: second idea for ${i.name}.`, `${a.label}: third idea for ${i.name}.`];
  return { ok: true, options: { [a.key]: opts } };
};

/** Stand-in for the strong-start pitches. */
const fakePitch: NonNullable<PlanData["fake"]>["pitch"] = async () => {
  await new Promise((r) => setTimeout(r, 150));
  return {
    ok: true,
    pitches: [
      { title: "The bell at the window", where: "The Drowned Eel's dock, as the boat ties up", happening: "The inn is burning and someone hammers on a shuttered upstairs window", tie: "Who cut the lamp valve? Rook's sister works the upstairs rooms", choice: "Break the shutter, run the stair, or chase the figure rowing away", senses: "Bells clang, tar smoke, heat on wet faces" },
      { title: "Pell's last request", where: "The harbor steps at dusk", happening: "Old Pell staggers up the steps, soaked, clutching a lamp valve", tie: "The missing ledger: Pell says it went down with the valve", choice: "Hide Pell, call the watch, or row out to the rock now", senses: "Gulls, a cough full of seawater, cold brass" },
      { title: "Guild notice on the door", where: "The Drowned Eel's front door, morning", happening: "Tide Guild thugs are nailing a strike notice over Brann Kettle's door", tie: "Tide Guild squeeze on Brann Kettle", choice: "Tear it down, pay the dues, or follow the thugs", senses: "Hammer blows, wet paper, fish guts" },
    ],
  };
};

/** "Make one for me" in Plan tonight: three fixed ideas; Use this one keeps the block in the browser only. */
const fakeBlockIdeas: NonNullable<NonNullable<PlanData["fake"]>["blockIdeas"]> = {
  ideas: async () => {
    await new Promise((r) => setTimeout(r, 150));
    return {
      ok: true,
      ideas: [
        { name: "Smugglers in the sea cave", type: "heist or sneak", variant: "infiltrate", summary: "Orrin's crew loads stolen lamp oil in the cave under the lighthouse. Get in, see who pays them, get out before the tide.", why: "Who is putting out the light?" },
        { name: "The governor's bargain", type: "talk", variant: "bargain", summary: "Governor Vey offers to clear Brannoc's debt if the party hands over Orrin's chart.", why: "Brannoc's goal: pay off his father's debts" },
        { name: "Wreckers on the cliff road", type: "fight", variant: "ambush", summary: "Fenmoor's wreckers wait above the cliff road with lanterns and crossbows.", why: "Fenmoor wrecks ships for salvage" },
      ],
    };
  },
  save: async ({ idea }) => ({ ok: true, id: `preview-${crypto.randomUUID()}`, name: idea.name }),
};

export function PrepPreview({ prep, refs, top, reference, plan }: { prep: Prep; refs?: Record<string, React.ReactNode>; top?: React.ReactNode; reference?: Record<string, PrepReference>; plan?: PlanData }) {
  return (
    <PrepSheet
      sessionId={S}
      worldId={W}
      initial={prep}
      index={index}
      onSave={async () => ({})}
      onMeta={async () => ({})}
      refs={refs}
      top={top}
      suggest={fakeSuggest}
      reference={reference}
      npcs={npcs}
      npcAi={fakeNpcAi}
      blocks={blocks}
      blockLinks={{ newHref: "/dev/m1/blocks/new", shelfHref: "/dev/m1/blocks" }}
      onBlocks={async () => ({})}
      onBlockField={async () => ({})}
      plan={plan && { ...plan, fake: { suggest: fakeField, pitch: fakePitch, blockIdeas: fakeBlockIdeas } }}
    />
  );
}

/** The prep header's ⋯ menu and Start session popup, with nothing sent anywhere. */
export function PrepHeaderPreview({ pcs }: { pcs: { id: string; name: string; player?: string }[] }) {
  return (
    <div className="flex items-center gap-2">
      <PrepMenu details={<p className="text-sm text-muted">Title, play date, in-world date, party location and recap.</p>} links={[{ label: "Table log", href: "/dev/m1/prep" }]} />
      <StartSession sessionId={S} pcs={pcs} stop={(e) => e.preventDefault()} />
    </div>
  );
}

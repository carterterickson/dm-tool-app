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
      plan={plan}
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

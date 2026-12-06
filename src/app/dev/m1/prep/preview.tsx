"use client";

import { AttendancePicker } from "@/features/sessions/attendance";
import { PrepSheet } from "@/features/sessions/prep-sheet";
import type { Prep } from "@/features/sessions/prep";
import type { PrepReference, Suggest } from "@/features/sessions/prep-sheet";
import type { NpcCardAiCall } from "@/features/sessions/npc-card-builder";
import type { NpcOption } from "@/features/sessions/npc-cards";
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

export function PrepPreview({ prep, rail, top, reference }: { prep: Prep; rail?: React.ReactNode; top?: React.ReactNode; reference?: Record<string, PrepReference> }) {
  return (
    <PrepSheet
      sessionId={S}
      worldId={W}
      initial={prep}
      index={index}
      onSave={async () => ({})}
      onMeta={async () => ({})}
      rail={rail}
      top={top}
      suggest={fakeSuggest}
      reference={reference}
      npcs={npcs}
      npcAi={fakeNpcAi}
    />
  );
}

export function AttendancePreview({ pcs }: { pcs: { id: string; name: string; player?: string }[] }) {
  return <AttendancePicker sessionId={S} pcs={pcs} initial={{}} onSave={async () => ({})} />;
}

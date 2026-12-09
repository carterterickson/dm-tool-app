"use client";

import type { suggestFields } from "@/features/ai/field-suggest";
import { StartFlow } from "@/features/start/start-flow";
import { C, W } from "../sample";

// Canned AI so the start situation's "Write it from my pitch" can be seen and tested without a key.
const OPTIONS = [
  "The salt barge burns at the Duskport quay as the party come ashore. Harbormaster Vell bars the gangway, shouting that the fire was set from inside. A smuggler in the water begs one PC by name to pull her out before the guild's men reach her. The tide is turning, and the barge is about to drift into the fish market.",
  "A drowned bell rings beneath Duskport at dawn, and the whole harbor goes silent. Sister Ama drags the party into the chapel and bolts the door: the bell only rings when the sea wants someone back. Her list has one PC's name on it, written in salt. Outside, the fishermen are already coming with ropes.",
  "The party wake on the guild's prison hulk with a stolen ledger sewn into one PC's coat. Guildmaster Orrin's men are searching cabin by cabin. A stowaway boy offers a way out through the bilge, if they take him with them. Above, the hulk's anchor chain is being cut.",
];
const canned: typeof suggestFields = async () => {
  await new Promise((r) => setTimeout(r, 400));
  return { ok: true, options: { start: OPTIONS } };
};

export function StartAiPreview() {
  return (
    <StartFlow
      aiCall={canned}
      data={{
        worldId: W,
        campaignId: C,
        campaignName: "New Saltmarch campaign",
        defaultName: "New Saltmarch campaign",
        startSituation: "",
        path: "solo",
        pitch: "Smugglers fight the salt guild for the soul of a drowning harbor town.",
        guide: { play_day: "Fridays", play_time: "19:00", cadence: "weekly" },
        invites: [],
        sessions: [],
      }}
    />
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import type { Update } from "@/features/after/after";
import { assembleAfter } from "@/features/after/assemble";
import { buildProposals, improvisedIn, readDebrief } from "@/features/memory/debrief";
import { SessionTabs } from "@/features/memory/views";
import { pageTitle } from "@/lib/site";
import { Frame, Head } from "../frame";
import { AfterPreview, RenownPreview } from "../preview";
import { combatants, events, id, index as m2Index, S, story, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("After the session preview") };

// Tonight's blocks (Stage 3 contract) and Run's outcome taps (Stage 4 contract).
const blocks = [
  { id: id(110), name: "Fire at the Drowned Eel", type: "block", summary: "Rescue under smoke", aliases: [], tags: [], status: "", campaign_id: null },
  { id: id(111), name: "Squeeze the ferryman", type: "block", summary: "Talk · Interrogate", aliases: [], tags: [], status: "", campaign_id: null },
  { id: id(112), name: "Ambush at the mill", type: "block", summary: "Fight · Ambush", aliases: [], tags: [], status: "", campaign_id: null },
  { id: id(113), name: "The guild's counter-offer", type: "block", summary: "Talk · Bargain", aliases: [], tags: [], status: "", campaign_id: null },
  { id: id(114), name: "Eels in the sluice", type: "block", summary: "Trap · Natural", aliases: [], tags: [], status: "", campaign_id: null },
  { id: id(120), name: "The Tide Guild buys the harbor", type: "clock", summary: "", aliases: [], tags: [], status: "running", campaign_id: null },
];
const index = [...m2Index, ...blocks];
const at = (min: number) => new Date(Date.UTC(2026, 10, 28, 19, min)).toISOString();
const prep = {
  attendance: { [id(52)]: "absent" },
  blocks: { order: [id(110), id(111), id(112), id(113)], spares: [id(114)], reveals: [{ blockId: id(112), secretId: id(71), text: "Marrow's signet on a goblin" }] },
  taps: [
    { blockId: id(110), outcome: "Brann saved", at: at(10), note: "Rook carried him out" },
    { blockId: id(111), outcome: "He talked", at: at(40) },
    { blockId: id(112), outcome: "Goblins routed", at: at(75), note: "Found Marrow's signet" },
  ],
};

const aiRecap = `**Where we were.** The party docked at @[Duskport](${id(20)}) as fire bells rang.

**What happened.** Rook carried @[Brann Kettle](${id(11)}) out of the burning Eel. The ferryman @[Old Pell](${id(90)}) admitted he saw smugglers at the mill. Goblins ambushed the party there, and one carried Captain Marrow's signet.

**Where we are now.** They stand in the ashes of @[Saltmarsh Mill](${id(22)}). Is Marrow really alive?`;
const aiCards: Update[] = [
  { key: `clock:${id(120)}`, kind: "clock", entityId: id(120), name: "The Tide Guild buys the harbor", by: 1, why: "Ysolde paid off the harbor watch while the party was at the mill." },
  { key: "thread:ai-0-who-is-paying-the-goblins", kind: "thread", name: "Who is paying the goblins?", why: "The goblins carried new guild coin." },
  { key: "new:npc:brother-vael", kind: "new_entry", name: "Brother Vael", type: "npc", summary: "A mill priest who hid the party from the goblins." },
  { key: "new:item:cracked-obsidian-key", kind: "new_entry", name: "Cracked obsidian key", type: "item", summary: "Found in the mill's ash; it fits no lock they've seen." },
];

export default function Page(props: PageProps<"/dev/m2/after">) {
  return (
    <Frame wide>
      <Head title="After the session · Session 5: Smoke over the mill" sub="Cool down, write the recap, update the world, share it. About 15 minutes." />
      <SessionTabs base="/dev/m2" sessionId={S} current="after" />
      <Suspense>
        <Body {...props} />
      </Suspense>
    </Frame>
  );
}

async function Body({ searchParams }: PageProps<"/dev/m2/after">) {
  const realWhisper = (await searchParams).engine === "whisper";
  const proposals = buildProposals({ events, combatants, index, locationId: id(20) });
  const session = { number: 5, prep, recap: "", location_id: id(20), in_world_date: "4th of Frostfall" };
  const pcs = story.filter((s) => s.type === "pc");
  const props = assembleAfter({ session, events, index, story, proposals, improvised: improvisedIn(index, 5), debrief: readDebrief({}), pcs });
  return (
      <AfterPreview sessionId={S} worldId={W} title="Session 5" pcs={pcs} index={index} ai={{ ready: true }} sharedAt={null} realWhisper={realWhisper} aiCards={aiCards} aiRecap={aiRecap} renown={<RenownPreview />} {...props} />
  );
}

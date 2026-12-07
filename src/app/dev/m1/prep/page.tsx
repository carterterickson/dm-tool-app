import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { makeResolver } from "@/features/lore/resolver";
import { LastTimeRef, PartyRef, SecretsRef, ThreadsRef } from "@/features/sessions/prep-reference";
import { carryForwardSecrets, partyNotes, readPrep, seedPrep, threadStatus } from "@/features/sessions/prep";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, id, index, prepText, story, W, worlds } from "../sample";
import { PrepHeaderPreview, PrepPreview } from "./preview";
import { ClueWarnings } from "@/features/story/clue-warnings";
import { rows as m3 } from "../../m3/sample";
import { factionLines } from "@/features/story/arcs";
import { shelfLines } from "@/features/lore/intake";
import { spotlightPcs, trackedFrom } from "@/features/sessions/plan";

export const metadata: Metadata = { title: pageTitle("Prep preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  const secrets = carryForwardSecrets(story);
  const pcs = story.filter((s) => s.type === "pc");
  const lastNotes = [
    { kind: "note", text: `Brann warned them about @[The Tide Guild](${id(30)})` },
    { kind: "moment", text: "Tamsin pickpocketed the harbormaster and got away with it" },
  ];
  const resolve = makeResolver(W, index);
  const threads = threadStatus(story, 5);
  const last = { number: 4, title: "Fog on the water", recap: `The party reached @[Duskport](${id(20)}) and met @[Ysolde Varn](${id(10)}). Mira's patron spoke through the harbor bell.` };
  const where = { id: id(20), name: "Duskport" };
  const notes = partyNotes(pcs, { lastAttendance: { [id(51)]: "late" }, needsMoment: new Set([id(52)]) });
  const party = <PartyRef pcs={pcs} notes={notes} worldId={W} href="/dev/m3/characters" />;
  const refs = {
    look_back: (
      <>
        <LastTimeRef last={last} notes={lastNotes} location={where} inWorldDate="3rd of Frostfall" resolve={resolve} />
        <ThreadsRef threads={threads} href="/dev/m1/story" />
      </>
    ),
    characters: party,
    world_turn: <ThreadsRef threads={threads} href="/dev/m1/story" />,
    blocks: (
      <>
        <ThreadsRef threads={threads} href="/dev/m1/story" />
        {party}
      </>
    ),
    strong_start: (
      <>
        <LastTimeRef last={last} notes={lastNotes} location={where} inWorldDate="3rd of Frostfall" resolve={resolve} short />
        {party}
      </>
    ),
    deepen: (
      <>
        <SecretsRef secrets={secrets} worldId={W} />
        <ClueWarnings ctx={{ worldId: W, campaignId: C }} rows={m3} />
      </>
    ),
    default: <SecretsRef secrets={secrets} worldId={W} />,
  };
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="prep" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Prep · Sat, Dec 5</p>
            <h1 className="text-3xl font-semibold tracking-tight">Session 5 · Smoke over the mill</h1>
          </div>
          <PrepHeaderPreview
            pcs={[
              ...pcs.map((p) => ({ id: p.id, name: p.name, player: p.fields.player || undefined })),
              { id: "guest", name: "Seraphina Wintermoor-Ashcombe of the Ninth Bell", player: "Guest" },
            ]}
          />
        </div>
        <PrepPreview
          prep={seedPrep(readPrep(prepText), secrets, pcs, lastNotes)}
          refs={refs}
          plan={{
            // Rook waited longest, Tamsin had the spotlight last session.
            pcs: spotlightPcs(pcs.map((pc, i) => ({ pc, perSession: [[0, 0, 0], [1, 0, 0], [0, 1, 1]][i] ?? [0, 0, 0], needsMoment: pc.id === id(52) }))),
            tracked: trackedFrom(m3),
            attach: [
              ...m3.filter((r) => ["faction", "npc"].includes(r.type)).map((r) => ({ id: r.id, name: r.name, group: r.type === "npc" ? "NPCs" : "Factions" })),
              ...pcs.map((r) => ({ id: r.id, name: r.name, group: "PCs" })),
            ],
            ctx: {
              threads: threads.filter((t) => !["resolved", "dropped"].includes(t.status)).map((t) => t.name),
              pcs: pcs.map((p) => ({ id: p.id, name: p.name })),
              situations: ["Goblin scavengers in the mill ruins", "Tide Guild thugs lean on Brann Kettle"],
            },
            ai: null,
            world: null,
            preview: true,
          }}
          reference={{
            blocks: {
              title: "On your idea shelf (3)",
              href: "/dev/m1/inbox",
              lines: shelfLines([
                { id: "a", name: "Bell ringer", fields: {} },
                { id: "b", name: "Graffiti on the docks", fields: { source: "player", from: "Jo" } },
                { id: "c", name: "A rival crew of treasure hunters", fields: { source: "table", parked: "2026-12-01" } },
              ]),
            },
            world_turn: { title: "From your Faction tracker", href: "/dev/m3/world#factions-h", lines: factionLines(m3.filter((r) => r.type === "faction")) },
          }}
        />
      </main>
    </ShellFrame>
  );
}

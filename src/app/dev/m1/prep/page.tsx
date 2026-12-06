import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { makeResolver } from "@/features/lore/resolver";
import { RenownStrip } from "@/features/renown/renown-board";
import { SessionTabs } from "@/features/memory/views";
import { NextSession } from "@/features/sessions/next-session";
import { carryForwardSecrets, partyNotes, readPrep, seedPrep, threadStatus } from "@/features/sessions/prep";
import { ShellFrame } from "@/features/shell/app-shell";
import { PrintButton } from "@/components/ui/print-button";
import { pageTitle } from "@/lib/site";
import { C, id, index, prepText, story, W, worlds } from "../sample";
import { AttendancePreview, PrepPreview } from "./preview";
import { ClueWarnings } from "@/features/story/clue-warnings";
import { rows as m3 } from "../../m3/sample";
import { arcLines, factionLines } from "@/features/story/arcs";
import { shelfLines } from "@/features/lore/intake";

export const metadata: Metadata = { title: pageTitle("Prep preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  const secrets = carryForwardSecrets(story);
  const pcs = story.filter((s) => s.type === "pc");
  const lastNotes = [
    { kind: "note", text: `Brann warned them about @[The Tide Guild](${id(30)})` },
    { kind: "moment", text: "Tamsin pickpocketed the harbormaster and got away with it" },
  ];
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="prep" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Prep · Salt and Ash</p>
            <h1 className="text-3xl font-semibold tracking-tight">Session 5 · Smoke over the mill</h1>
            <p className="text-sm text-muted">Planned · Sat, Dec 5</p>
          </div>
          <div className="flex gap-2 print:hidden">
            <PrintButton label="Print prep" />
          </div>
        </div>
        <SessionTabs base={`/dev/m1`} sessionId="prep" current="prep" />
        <PrepPreview
          prep={seedPrep(readPrep(prepText), secrets, pcs, lastNotes)}
          top={<ClueWarnings ctx={{ worldId: W, campaignId: C }} rows={m3} />}
          reference={{
            characters: { title: "From your Character Arcs sheet", href: "/dev/m3/characters", lines: arcLines(m3.filter((r) => r.type === "pc"), new Set([id(50)])) },
            idea_shelf: {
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
          rail={
            <>
              {/* One long name to check the buttons stay lined up. */}
              <AttendancePreview
                pcs={[
                  ...pcs.map((p) => ({ id: p.id, name: p.name, player: p.fields.player || undefined })),
                  { id: "guest", name: "Seraphina Wintermoor-Ashcombe of the Ninth Bell", player: "Guest" },
                ]}
              />
              <RenownStrip
                worldId={W}
                campaignId={C}
                tracks={[
                  { id: "r1", name: "", fields: { toward: id(30), score: "-3", perks: "-3 | Double berth fees" } },
                  { id: "r2", name: "", fields: { toward: id(20), score: "4", perks: "2 | Locals point the way" } },
                ]}
                names={{ [id(30)]: "The Tide Guild", [id(20)]: "Duskport" }}
                attitudes={{ [id(30)]: "wary" }}
                pending={2}
                preview
              />
            </>
          }
        />
        <h2 className="mt-2 text-lg font-semibold">For reference</h2>
        <NextSession
          worldId={W}
          campaignId={C}
          last={{ number: 4, title: "Fog on the water", recap: `The party reached @[Duskport](${id(20)}) and met @[Ysolde Varn](${id(10)}). Mira's patron spoke through the harbor bell.` }}
          lastNotes={lastNotes}
          location={{ id: id(20), name: "Duskport" }}
          inWorldDate="3rd of Frostfall"
          threads={threadStatus(story, 5)}
          secrets={secrets}
          pcs={pcs}
          pcNotes={partyNotes(pcs, { lastAttendance: { [id(51)]: "late" }, needsMoment: new Set([id(52)]) })}
          resolve={makeResolver(W, index)}
        />
      </main>
    </ShellFrame>
  );
}

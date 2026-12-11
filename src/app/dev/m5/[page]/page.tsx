import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { GuestJoin } from "@/features/players/guest-join";
import { HandoutsAdmin, LiveTableCard, MapSharingAdmin } from "@/features/players/handouts-admin";
import { MapsView } from "@/features/players/maps-view";
import { JoinForm } from "@/features/players/join-form";
import { LiveRelay } from "@/features/players/live-relay";
import { PhoneScreen } from "@/features/players/phone-screen";
import { PlayerShell, type PlayerTab } from "@/features/players/player-shell";
import { spellDetailsForSheet } from "@/features/players/sheet5e/spell-details";
import { AidsView, CharacterSheetForm, JournalView, PartyView, PlayerHome, WikiEntity, WikiIndex } from "@/features/players/player-views";
import { PlayersAdmin } from "@/features/players/players-admin";
import { ApprovalInbox } from "@/features/proposals/approval-inbox";
import { PitchView } from "@/features/proposals/pitch-view";
import { PlayerGuide } from "@/features/zero/player-guide";
import { sampleGuide } from "../../m1/zero/sample";
import { HandoutsView, MoreView, PreviouslyOn, RecapsView } from "@/features/players/table-views";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../../m1/sample";
import { noop, noopJoin } from "../noop";
import * as s from "../sample";

export const metadata: Metadata = { title: pageTitle("M5 preview") };

const PAGES = ["home", "wiki", "entity", "character", "aids", "journal", "party", "players", "join", "live", "live-order", "handouts", "recaps", "more", "relay", "pitch", "approvals", "join-guest", "maps", "guide"] as const;
export function generateStaticParams() {
  return PAGES.map((page) => ({ page }));
}

export default async function Page({ params, searchParams }: PageProps<"/dev/m5/[page]">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  const { page } = await params;
  const shell = (tab: PlayerTab, body: React.ReactNode) => (
    <PlayerShell campaign={s.campaign} tab={tab}>
      {body}
    </PlayerShell>
  );
  switch (page) {
    case "home":
      return shell("home", <PlayerHome campaignId={C} rows={s.rows} since={s.since} nudges={s.nudges} lastSession={{ number: 5, title: "Smoke over the mill" }} markSeen={noop} recap={<PreviouslyOn campaignId={C} recap={s.recaps[0]} rows={s.rows} />} />);
    case "wiki":
      return shell("wiki", <WikiIndex campaignId={C} rows={s.rows} />);
    case "entity":
      return shell("wiki", <WikiEntity campaignId={C} row={s.rows[0]} rows={s.rows} />);
    case "character":
      return (
        <Suspense>
          <DevCharacter searchParams={searchParams} />
        </Suspense>
      );
    case "aids":
      return shell("aids", <AidsView sheet={s.sheet} spells={s.spells} details={spellDetailsForSheet(s.sheet.spells, s.sheet.dnd5e)} seed="session-5" />);
    case "journal":
      return shell("journal", <JournalView campaignId={C} me={s.ANA} entries={s.journal} names={{ [s.ANA]: "Jo", [s.roster[1].user_id]: "Alex" }} save={noop} remove={noop} />);
    case "party":
      return shell("party", <PartyView campaignId={C} roster={s.roster} notes={s.party} save={noop} />);
    case "players":
      return (
        <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="players" paletteIndex={index}>
          <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6">
            <PlayersAdmin
              worldId={W}
              campaignId={C}
              origin="https://dm-tool-three.vercel.app"
              data={s.admin}
              actions={{ createInvite: noop, revokeInvite: noop, linkPc: noop, removePlayer: noop, sendNudge: noop, saveDmNote: noop, setSyncStats: noop, setReveal: noop }}
            />
            <LiveTableCard liveHref="#" />
            <HandoutsAdmin
              worldId={W}
              campaignId={C}
              assets={s.handoutAdmin.assets}
              reveals={s.handoutAdmin.reveals}
              people={s.roster}
              reveal={noop}
              hide={noop}
            />
            <MapSharingAdmin worldId={W} campaignId={C} maps={s.mapShares} share={noop} />
          </main>
        </ShellFrame>
      );
    case "join":
      return (
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted">You&apos;re invited to</p>
            <h1 className="text-3xl font-semibold tracking-tight">{s.campaign.name}</h1>
            <p className="text-muted">in the world of {s.campaign.worldName}</p>
          </div>
          <JoinForm token="preview" defaultName="Jo" join={noopJoin} />
        </main>
      );
    case "join-guest":
      return (
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted">You&apos;re invited to</p>
            <h1 className="text-3xl font-semibold tracking-tight">{s.campaign.name}</h1>
            <p className="text-muted">in the world of {s.campaign.worldName}</p>
          </div>
          <p>Sign in first. It takes a minute and needs no password.</p>
          <a href="#" className="inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-text">
            Sign in to join
          </a>
          <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
          <GuestJoin token="preview" join={noopJoin} />
        </main>
      );
    case "live":
      return shell("live", <PhoneScreen campaignId={C} scene={s.mapScene} initiative={s.orderScene} frameUrl={s.frameUrl} connected nudge={{ text: "You hear the ogre mutter your patron's name." }} />);
    case "live-order":
      return shell("live", <PhoneScreen campaignId={C} scene={s.orderScene} initiative={s.orderScene} frameUrl={null} connected initialTab="order" />);
    case "handouts":
      return shell("handouts", <HandoutsView handouts={s.handouts} />);
    case "recaps":
      return shell("recaps", <RecapsView campaignId={C} recaps={s.recaps} rows={s.rows} />);
    case "maps":
      return shell("maps", <MapsView campaignId={C} maps={[s.worldMap]} current={null} known={s.rows.map((r) => r.id)} />);
    case "more":
      return shell("more", <MoreView campaignId={C} />);
    case "relay":
      return (
        <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6">
          <div>
            <p className="text-xs text-muted">{s.campaign.name}</p>
            <h1 className="text-xl font-semibold tracking-tight">Phones at the table</h1>
          </div>
          <LiveRelay campaignId={C} playUrl={`https://dm-tool-three.vercel.app/play/${C}/live`} />
        </main>
      );
    case "guide":
      return shell(
        "more",
        <>
          <h1 className="text-2xl font-semibold tracking-tight">Campaign guide</h1>
          <PlayerGuide guide={sampleGuide} truths={[{ id: "t1", name: "The sea took the old capital", summary: "Its bells still ring at low tide" }]} houseRules={[{ id: "h1", name: "Potions are a bonus action", summary: "Your own potion only" }]} wikiHref={() => "#"} pitchHref={(t) => `/dev/m5/pitch?type=${t}`} />
        </>,
      );
    case "pitch":
      return shell("pitch", <PitchView campaignId={C} me={s.ANA} pages={s.rows.filter((r) => r.tier === "full")} pitches={s.myPitches} actions={{ pitch: noop, revise: noop, withdraw: noop, comment: noop }} preview />);
    case "approvals":
      return (
        <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="players" paletteIndex={index}>
          <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
            <h1 className="text-2xl font-semibold tracking-tight">Approvals</h1>
            <ApprovalInbox worldId={W} campaignId={C} proposals={s.proposals} actions={{ decide: noop, approveMany: noop }} preview />
          </main>
        </ShellFrame>
      );
    default:
      notFound();
  }
}

/** The sheet, or its Build page with ?build=1 (reads the URL, so it renders at request time). */
async function DevCharacter({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const build = (await searchParams).build === "1";
  return (
    <PlayerShell campaign={s.campaign} tab="character" wide={build ? true : "full"}>
      <CharacterSheetForm campaignId={C} sheet={s.sheet} save={noop} build={build} rows={s.rows} details={spellDetailsForSheet(s.sheet.spells, s.sheet.dnd5e)} basePath="/dev/m5/character" live={false} notes={devNotes()} />
    </PlayerShell>
  );
}

/** Two quick notes from "this session" for the sheet preview (card #532). */
function devNotes() {
  const now = Date.now();
  // Both notes stay "today" even just after midnight (the e2e counts "2 today").
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const ago = (m: number) => new Date(Math.max(now - m * 60_000, day.getTime() + (m < 30 ? 2 : 1) * 1000)).toISOString();
  return [
    { id: "n2", body: "Harbormaster Vell owes us 20 gp for the eel job.", at: ago(20) },
    { id: "n1", body: "The bell tolls at midnight, not dawn. Ask Brother Osk why.", at: ago(65) },
  ];
}

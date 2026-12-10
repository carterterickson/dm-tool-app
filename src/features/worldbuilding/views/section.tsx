import { PartyStats } from "@/features/party/party-stats";
import type { Stats } from "@/features/party/quick-stats";
import { PackWorkbench } from "@/features/systems/pack-workbench";
import { pcLevels } from "../party";
import { TABS, WbPage, type TabKey, type WbRow } from "../ui";
import type { Link as EntityLink } from "../health";
import type { TimelineSession } from "../timeline";
import { CalendarView } from "./calendar";
import { CosmosView } from "./cosmos";
import { HealthView } from "./health";
import { TimelineView } from "./timeline";
import { EconomyView } from "./economy";
import { OverviewView } from "./overview";
import { PantheonView } from "./pantheon";
import { PeoplesView } from "./peoples";
import { RulesView } from "./rules";
import { SoundView } from "./sound";
import { TablesView } from "./tables";
import { TravelView } from "./travel";
import type { Gap } from "../buddy";
import { RULE_TYPE } from "../buddy";
import { BuddyStart } from "../buddy-start";
import { WorldRules } from "../world-rules";

const INTRO: Record<string, string> = {
  "": "Fill gaps, brainstorm, or write freely; every idea is checked against what already exists. The areas below use normal lore entries, so everything links and searches.",
  peoples: "Give NPCs and places a consistent flavor. Sample names teach the generator how a culture sounds.",
  pantheon: "Gods, what they want, who they hate, and who serves them.",
  rules: "The laws of your world, the basics, magic systems and house rules. House rules marked for the Run screen show up next to combat.",
  tables: "Tap a table to roll. Your own tables can nest others with {{table:Name}}, and a table set to a region or culture wins there.",
  travel: "Plan a trip day by day with weather and encounter checks, log what each character does between adventures, and move the calendar when time passes.",
  economy: "Prices, shops and treasure without improvising every number.",
  cosmos: "The planes beyond the world. Link planes with @ to draw the connections.",
  sound: "Tap a mood to set the scene. Files crossfade and loop; YouTube and Spotify play in their own player.",
  systems: "The core stays system-neutral. A pack supplies stat blocks, rolls and encounter math. Below it, the party's numbers.",
  calendar: "Your world's months, weeks, moons and holidays. Move the date forward as time passes in play.",
  timeline: "History and play on one line. Sessions with an in-world date land here on their own.",
  health: "What to fill in next: thin entries your party is about to meet, loose ends, and clashing facts.",
};

export function isSection(s: string): s is TabKey {
  return TABS.some((t) => t.key === s);
}

export type SectionProps = {
  worldId: string;
  section: TabKey;
  rows: WbRow[];
  campaigns: { id: string; name: string }[];
  campaignId?: string;
  domain?: string;
  preview?: boolean;
  /** Where the tabs link to. Previews use /dev/m6. */
  base?: string;
  sessions?: TimelineSession[];
  links?: EntityLink[];
  upcoming?: string[];
  /** Query params: calendar month (m), timeline zoom and about. */
  month?: string;
  zoom?: string;
  about?: string;
  /** PC numbers from the players' sheets, by PC id (Party stats, card #534). */
  sheets?: Record<string, Stats>;
  /** Overview: the buddy's "What's missing?" list. */
  gaps?: Gap[];
  ai?: { ready: boolean; why?: string };
};

/** One worldbuilding page. Rendered by the real route and the /dev/m6 previews. */
export function WorldbuildingSection({ worldId, section, rows, campaigns, campaignId, domain, preview, base = `/w/${worldId}/build`, sessions = [], links = [], upcoming = [], month, zoom, about, gaps = [], ai = { ready: false }, sheets }: SectionProps) {
  const title = TABS.find((t) => t.key === section)?.label ?? "Worldbuilding";
  const setting = rows.find((r) => r.type === "setting");
  return (
    <WbPage base={base} current={section} title={section ? title : "Worldbuilding"} intro={INTRO[section]}>
      {section === "" && (
        <>
          <BuddyStart base={base} gaps={gaps} />
          <h2 className="mt-2 text-lg font-semibold tracking-tight">Areas</h2>
          <OverviewView base={base} rows={rows} />
        </>
      )}
      {section === "peoples" && <PeoplesView worldId={worldId} rows={rows} preview={preview} />}
      {section === "pantheon" && <PantheonView worldId={worldId} rows={rows} domain={domain} base={`${base}/pantheon`} />}
      {section === "rules" && (
        <>
          <WorldRules worldId={worldId} rules={rows.filter((r) => r.type === RULE_TYPE)} ai={ai} preview={preview} />
          <RulesView worldId={worldId} rows={rows} />
        </>
      )}
      {section === "economy" && <EconomyView base={`${base}/economy`} worldId={worldId} rows={rows} campaigns={campaigns} campaignId={campaignId ?? campaigns[0]?.id} preview={preview} />}
      {section === "tables" && <TablesView worldId={worldId} rows={rows} preview={preview} />}
      {section === "travel" && <TravelView base={`${base}/travel`} worldId={worldId} rows={rows} campaigns={campaigns} campaignId={campaignId ?? campaigns[0]?.id} preview={preview} />}
      {section === "cosmos" && <CosmosView worldId={worldId} rows={rows} />}
      {section === "sound" && <SoundView worldId={worldId} rows={rows} />}
      {section === "calendar" && <CalendarView worldId={worldId} rows={rows} sessions={sessions} month={month} base={`${base}/calendar`} preview={preview} />}
      {section === "timeline" && <TimelineView worldId={worldId} rows={rows} sessions={sessions} zoom={zoom} about={about} base={`${base}/timeline`} />}
      {section === "health" && <HealthView worldId={worldId} rows={rows} links={links} upcoming={upcoming} />}
      {section === "systems" && (
        <div className="flex flex-col gap-2">
          <PackWorkbench defaultPack={setting?.fields.system} partyLevels={pcLevels(rows.filter((r) => !campaignId || r.campaign_id === campaignId))} />
          <p className="text-sm text-muted">
            The world’s default system is set in{" "}
            <a className="text-accent underline" href={setting ? `/w/${worldId}/lore/${setting.id}/edit` : `/w/${worldId}/lore/new?type=setting&name=World%20rules`}>
              World rules
            </a>
            .
          </p>
          <h2 className="mt-4 text-lg font-semibold">Party stats</h2>
          <p className="text-sm text-muted">The numbers the party strip and initiative use. A character with a player&apos;s sheet reads straight from it; type numbers only for the rest.</p>
          <PartyStats
            worldId={worldId}
            pcs={rows.filter((r) => r.type === "pc" && (!campaignId || r.campaign_id === campaignId) && !["retired", "dead"].includes(r.status)).map((r) => ({ id: r.id, name: r.name, fields: r.fields, sheet: sheets?.[r.id] }))}
            preview={preview}
          />
        </div>
      )}
    </WbPage>
  );
}

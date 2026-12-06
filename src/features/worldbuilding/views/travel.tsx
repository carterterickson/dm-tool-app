import Link from "next/link";
import type { RandomTable } from "@/features/tables/random";
import { DowntimeBoard } from "@/features/travel/downtime-board";
import { JourneyPlanner } from "@/features/travel/journey-planner";
import type { WbRow } from "../ui";

type Campaign = { id: string; name: string };

/** Journeys and downtime for one campaign (F-04.08). */
export function TravelView({ worldId, rows, campaigns, campaignId, base, preview }: { worldId: string; rows: WbRow[]; campaigns: Campaign[]; campaignId?: string; base: string; preview?: boolean }) {
  const inCampaign = (r: WbRow) => !campaignId || r.campaign_id === campaignId;
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const journeys = rows.filter((r) => r.type === "journey" && inCampaign(r)).sort(byName);
  const downtime = rows.filter((r) => r.type === "downtime" && inCampaign(r));
  const pcs = rows.filter((r) => r.type === "pc" && inCampaign(r)).map((r) => ({ id: r.id, name: r.name })).sort(byName);
  const places = rows.filter((r) => r.type === "location").map((r) => ({ id: r.id, name: r.name })).sort(byName);
  const regions = rows.filter((r) => r.type === "location" || r.type === "culture").map((r) => ({ id: r.id, name: r.name })).sort(byName);
  const tables: RandomTable[] = rows
    .filter((r) => r.type === "random_table")
    .map((r) => ({ id: r.id, name: r.name, rows: r.fields.rows ?? "", die: r.fields.die || undefined, where: r.fields.where || undefined }));
  const cal = rows.find((r) => r.type === "calendar");
  const calendar = cal ? { id: cal.id, fields: cal.fields } : undefined;
  const worldTurnHref = campaignId ? `/w/${worldId}/c/${campaignId}/world` : undefined;

  return (
    <div className="flex flex-col gap-8">
      {campaigns.length > 1 && (
        <nav aria-label="Campaign" className="flex flex-wrap gap-1">
          {campaigns.map((c) => (
            <Link key={c.id} href={`${base}?campaign=${c.id}`} className={`rounded-full border px-2 py-0.5 text-xs ${c.id === campaignId ? "border-accent bg-accent-soft" : "border-border text-muted"}`}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Journey</h2>
        {!calendar && <p className="text-sm text-muted">Set up a calendar to see dates for each day and move time forward on arrival.</p>}
        <JourneyPlanner
          worldId={worldId}
          campaignId={campaignId}
          journeys={journeys}
          places={places}
          regions={regions}
          tables={tables}
          calendar={calendar}
          worldTurnHref={worldTurnHref}
          preview={preview}
        />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Downtime</h2>
        <DowntimeBoard worldId={worldId} campaignId={campaignId} pcs={pcs} rows={downtime} calendarId={calendar?.id} worldTurnHref={worldTurnHref} preview={preview} />
      </section>
    </div>
  );
}

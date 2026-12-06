import Link from "next/link";
import type { PlayerMap as PlayerMapRow } from "./data";
import { PlayerMap } from "./player-map";
import { playHref } from "./wiki";

/** Player Maps page: the shared world maps, one shown at a time (T-10.02.04). */
export function MapsView({ campaignId, maps, current, known }: { campaignId: string; maps: PlayerMapRow[]; current: string | null; known: string[] }) {
  const map = maps.find((m) => m.id === current) ?? maps[0];
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Maps</h1>
      {!map ? (
        <p className="text-sm text-muted">No maps yet. When your DM shares a world map, it shows up here with the places you know.</p>
      ) : (
        <>
          {maps.length > 1 && (
            <nav aria-label="Shared maps" className="flex gap-2 overflow-x-auto">
              {maps.map((m) => (
                <Link
                  key={m.id}
                  href={`${playHref(campaignId, "/maps")}?map=${m.id}`}
                  aria-current={m.id === map.id ? "page" : undefined}
                  className={`inline-flex min-h-10 shrink-0 items-center rounded-md border px-3 text-sm font-medium ${m.id === map.id ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
                >
                  {m.name}
                </Link>
              ))}
            </nav>
          )}
          <h2 className="text-base font-semibold">{map.name}</h2>
          <PlayerMap key={map.id} campaignId={campaignId} map={map} known={known} />
        </>
      )}
    </>
  );
}

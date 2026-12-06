import { button, buttonQuiet, card, input } from "@/components/ui/styles";

type Action = (form: FormData) => void | Promise<void>;
const h2 = "text-base font-semibold";
const small = "text-sm text-muted";

/**
 * DM side of handouts (F-10.03.02): reveal a file from the asset library to the party or one
 * player, and take it back. Lives on the Handouts page, where the handouts are (choice 10).
 */
export function HandoutsAdmin({
  worldId,
  campaignId,
  assets,
  reveals,
  people,
  reveal,
  hide,
}: {
  worldId: string;
  campaignId: string;
  assets: { id: string; name: string; kind: string }[];
  reveals: { id: string; asset_id: string; user_id: string | null; caption: string; revealed_at: string }[];
  people: { user_id: string; display_name: string }[];
  reveal: Action;
  hide: Action;
}) {
  const ids = (
    <>
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="campaignId" value={campaignId} />
    </>
  );
  const assetName = (id: string) => assets.find((a) => a.id === id)?.name ?? "A file";
  const personName = (id: string | null) => (id ? people.find((p) => p.user_id === id)?.display_name || "A player" : "Whole party");
  return (
    <div className="flex flex-col gap-8">
      <section aria-label="Share handouts with players" className="flex flex-col gap-3">
        <h2 className={h2}>Share with players</h2>
        {assets.length === 0 ? (
          <p className={small}>Upload pictures or PDFs in Assets first, then hand them out here.</p>
        ) : (
          <form action={reveal} className={`${card} flex flex-col gap-3`}>
            {ids}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
                File
                <select name="assetId" required className={input}>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.kind === "pdf" ? " (PDF)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium sm:w-48">
                Give to
                <select name="to" defaultValue="party" className={input}>
                  <option value="party">Whole party</option>
                  {people.map((p) => (
                    <option key={p.user_id} value={p.user_id}>
                      {p.display_name || "Player"} only
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Caption (optional)
              <input name="caption" maxLength={300} placeholder="Found nailed to the tavern door" className={input} />
            </label>
            <button className={`${button} self-start`}>Hand out</button>
          </form>
        )}
        {reveals.length > 0 && (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
            {reveals.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{assetName(r.asset_id)}</p>
                  <p className={`${small} truncate`}>
                    {personName(r.user_id)}
                    {r.caption ? ` · ${r.caption}` : ""}
                  </p>
                </div>
                <form action={hide}>
                  {ids}
                  <input type="hidden" name="id" value={r.id} />
                  <button className={`${buttonQuiet} min-h-9`}>Take back</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** DM: which world maps players can browse between sessions (T-10.02.04). */
export function MapSharingAdmin({
  worldId,
  campaignId,
  maps,
  share,
}: {
  worldId: string;
  campaignId: string;
  maps: { id: string; name: string; shared: boolean }[];
  share: Action;
}) {
  return (
    <section aria-label="Share maps with players" className="flex flex-col gap-3">
      <h2 className={h2}>Share with players</h2>
      <p className={small}>Shared maps show only pins, regions and routes you marked for the party. The secrets layer never shows.</p>
      {maps.length === 0 ? (
        <p className={small}>No world maps yet. Make one in Maps first.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {maps.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2">
              <p className="min-w-0 flex-1 truncate font-medium">{m.name}</p>
              {m.shared && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs">Players can see</span>}
              <form action={share}>
                <input type="hidden" name="worldId" value={worldId} />
                <input type="hidden" name="campaignId" value={campaignId} />
                <input type="hidden" name="mapId" value={m.id} />
                <input type="hidden" name="share" value={m.shared ? "off" : "on"} />
                <button className={`${m.shared ? buttonQuiet : button} min-h-9`}>{m.shared ? "Stop sharing" : "Share"}</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Players page: open the relay that mirrors the TV onto player phones (F-10.09). */
export function LiveTableCard({ liveHref }: { liveHref: string }) {
  return (
    <section aria-label="Live table" className="flex flex-col gap-3">
      <h2 className={h2}>Live table on phones</h2>
      <div className={`${card} flex flex-col gap-3 sm:flex-row sm:items-center`}>
        <p className={`${small} flex-1`}>
          Players see the TV on their phones: the map with fog, the turn order, and pictures you show. Open this next to the
          session cockpit and keep it open while you play.
        </p>
        <a href={liveHref} target="dm-tool-phones" className={button}>
          Share to phones
        </a>
      </div>
    </section>
  );
}

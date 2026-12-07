import { roster } from "./data";

/**
 * Shown to the DM on player pages that belong to one player (Character, My turn, the home card)
 * when they aren't previewing anyone: the DM has no character of their own, so offer each player's view.
 */
export async function DmPickPlayer({ campaignId, what, page = "" }: { campaignId: string; what: string; /** "/character": where the preview opens. */ page?: string }) {
  const people = (await roster(campaignId).catch(() => [])).filter((p) => p.role === "player" || p.role === "viewer");
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dm-only-line bg-dm-only-soft p-4 text-sm">
      <p className="font-semibold text-dm-only">You&apos;re the DM, so you have no {what} here.</p>
      {people.length ? (
        <>
          <p className="text-muted">See it the way one of your players does:</p>
          <ul className="flex flex-wrap gap-2">
            {people.map((p) => {
              const pcs = p.pcs.map((c) => c.name).join(", ");
              const who = p.display_name || "Player";
              return (
                <li key={p.user_id}>
                  <a
                    href={`/play/${campaignId}/preview?as=${p.user_id}${page ? `&to=${page}` : ""}`}
                    className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-3 font-semibold hover:border-accent"
                  >
                    Preview as {pcs ? `${pcs} (${who})` : who}
                  </a>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="text-muted">No players have joined yet. Once they do, you can preview this page as any of them.</p>
      )}
    </div>
  );
}

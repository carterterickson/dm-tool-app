import Link from "next/link";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { requireUser } from "@/features/worlds/data";
import { claimPc, requestPc } from "./character-pick-actions";
import { NEW_PLAYER, previewing } from "./data";
import { playHref } from "./wiki";

/**
 * A player with no character (first-time review, choice 7, Carter's mix of A and B): claim one of
 * the DM's characters nobody plays yet, or make one that goes to the DM for approval. Everything
 * else in the portal works meanwhile, so they can look around while they wait.
 */
export async function CharacterPick({ campaignId }: { campaignId: string }) {
  const { supabase, user } = await requireUser();
  // In a DM's preview, show what that player would see: their own requests only, none for "A new player".
  const as = await previewing(campaignId);
  const viewer = as ?? user.id;
  const [open, mine] = await Promise.all([
    supabase.rpc("unclaimed_pcs", as ? { p_campaign: campaignId, p_as: as } : { p_campaign: campaignId }).then((r) => r.data ?? []),
    viewer === NEW_PLAYER
      ? Promise.resolve([] as { id: string; name: string; status: string }[])
      : supabase.from("proposals").select("id, name, status").eq("campaign_id", campaignId).eq("entity_type", "pc").eq("author_id", viewer).in("status", ["pending", "changes"]).then((r) => r.data ?? []),
  ]);
  const hidden = <input type="hidden" name="campaignId" value={campaignId} />;
  return (
    <section aria-labelledby="pick-h" className="flex flex-col gap-4 rounded-lg border border-accent/30 bg-accent-soft p-4">
      <div className="flex flex-col gap-1">
        <h2 id="pick-h" className="text-lg font-semibold">
          {mine.length ? "Your character is waiting for your DM" : "Which character is yours?"}
        </h2>
        <p className="text-sm text-muted">
          {mine.length
            ? `Your DM will approve ${mine.map((m) => m.name).join(" and ")} soon. Look around while you wait.`
            : "Pick yours if your DM made it already, or make your own. You can look around first, too."}
        </p>
      </div>
      {mine.some((m) => m.status === "changes") && (
        <Link href={playHref(campaignId, "/pitch")} className="self-start text-sm font-semibold text-accent hover:underline">
          Your DM asked for changes. See their note →
        </Link>
      )}
      {open.length > 0 && (
        <ul aria-label="Characters nobody plays yet" className="flex flex-col gap-2">
          {open.map((pc) => (
            <li key={pc.id} className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface px-3 py-2">
              <span className="min-w-0">
                <span className="block font-semibold">{pc.name}</span>
                {pc.summary && <span className="block truncate text-sm text-muted">{pc.summary}</span>}
              </span>
              <form action={claimPc}>
                {hidden}
                <input type="hidden" name="entityId" value={pc.id} />
                <button className={`${buttonQuiet} shrink-0`} aria-label={`${pc.name} is me`}>
                  That&apos;s me
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <details className="group" open={open.length === 0 && mine.length === 0}>
        <summary className="cursor-pointer text-sm font-semibold text-accent">
          {open.length ? "Not there? Make your character" : "Make your character"}
        </summary>
        <form action={requestPc} className="mt-3 flex flex-col gap-2">
          {hidden}
          <label htmlFor="pc-name" className="text-sm font-medium">
            Character name
          </label>
          <input id="pc-name" name="name" required maxLength={200} className={input} />
          <label htmlFor="pc-about" className="text-sm font-medium">
            A line about them (optional)
          </label>
          <input id="pc-about" name="about" maxLength={2000} placeholder="e.g. Tiefling warlock who owes a sea hag a favor" className={input} />
          <button className={`${button} self-start`}>Send to my DM</button>
          <p className="text-xs text-muted">Your DM approves it, then it&apos;s yours. You fill in the full sheet after.</p>
        </form>
      </details>
    </section>
  );
}

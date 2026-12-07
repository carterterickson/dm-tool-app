import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { button, input, label, select, textarea } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import { submitWikiEntry } from "@/features/players/entry-actions";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { playHref, wikiHref } from "@/features/players/wiki";
import { myPitches } from "@/features/proposals/data";
import { isPitchType, PITCH_TYPES } from "@/features/proposals/proposals";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("New wiki entry") };

type Props = PageProps<"/play/[campaignId]/wiki/new">;

const STATUS: Record<string, string> = { pending: "Waiting for your DM", changes: "Your DM asked for changes", approved: "Added to the wiki", belief: "Added as a rumor", rejected: "Not added" };

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <NewEntry {...props} />
    </Suspense>
  );
}

/** Quick form (pick A): kind, name, what you know. It goes to the DM's Inbox, and the list below shows what happened. */
async function NewEntry({ params, searchParams }: Props) {
  const { campaignId } = await params;
  const sp = await searchParams;
  const sent = typeof sp.sent === "string" ? sp.sent.slice(0, 80) : "";
  const start = typeof sp.type === "string" && isPitchType(sp.type) ? sp.type : "npc";
  const { campaign } = await loadPlay(campaignId);
  const mine = (await myPitches(campaignId).catch(() => [])).filter((p) => p.kind === "new").slice(0, 20);
  return (
    <PlayerShell campaign={campaign} tab="wiki" wide={false} back={{ href: playHref(campaignId, "/wiki"), label: "Wiki" }}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">New entry</h1>
          <p className="text-sm text-muted">Met someone, found a place, heard a rumor? Write it down. It goes to your DM, who adds it to the wiki.</p>
        </div>
        {sent && (
          <p role="status" className="rounded-lg border border-accent bg-accent-soft px-3 py-2 text-sm">
            Sent “{sent}” to your DM. You&apos;ll see it below once they add it.
          </p>
        )}
        <form action={submitWikiEntry} className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
          <input type="hidden" name="campaignId" value={campaignId} />
          <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <label className={label}>
              Kind
              <select name="type" defaultValue={start} className={select}>
                {PITCH_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Name
              <input name="name" required maxLength={200} placeholder="The one-eyed harbor master" className={input} />
            </label>
          </div>
          <label className={label}>
            What you know
            <textarea name="body" required rows={5} maxLength={20000} placeholder="Where you met them, what they said, what you suspect…" className={textarea} />
          </label>
          <button className={`${button} self-start`}>Send to the DM</button>
        </form>
        {mine.length > 0 && (
          <section aria-labelledby="mine-h" className="flex flex-col gap-2">
            <h2 id="mine-h" className="font-semibold">
              Your entries
            </h2>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {mine.map((p) => (
                <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2 text-sm">
                  <span>
                    {p.result_id && (p.status === "approved" || p.status === "belief") ? (
                      <Link href={wikiHref(campaignId, p.result_id)} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{p.name}</span>
                    )}
                    <span className="text-muted"> · {typeDef(p.entity_type).label}</span>
                  </span>
                  <span className={p.status === "approved" || p.status === "belief" ? "text-good" : "text-muted"}>{STATUS[p.status] ?? p.status}</span>
                </li>
              ))}
            </ul>
            <Link href={playHref(campaignId, "/pitch")} className="self-start text-sm text-accent hover:underline">
              Reply to your DM&apos;s notes on Pitch lore
            </Link>
          </section>
        )}
      </div>
    </PlayerShell>
  );
}

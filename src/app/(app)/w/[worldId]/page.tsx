import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { button, card } from "@/components/ui/styles";
import { setCampaignArchived } from "@/features/worlds/actions";
import { AddCampaignTile } from "@/features/worlds/add-campaign";
import { getWorld, rememberWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { SampleWorldButton } from "@/features/sample/sample-ui";
import { SAMPLE_MARKER } from "@/features/sample/marker";

/** The worldbuilding sections shown as shortcuts on the world card. */
const WORLD_SHORTCUTS = [
  ["peoples", "Peoples"],
  ["pantheon", "Pantheon"],
  ["rules", "World rules"],
  ["economy", "Economy"],
  ["calendar", "Calendar"],
  ["cosmos", "Cosmos"],
] as const;

export const metadata: Metadata = { title: pageTitle("World overview") };

export default function WorldPage({ params }: PageProps<"/w/[worldId]">) {
  return (
    <World params={params} />
  );
}

async function World({ params }: Pick<PageProps<"/w/[worldId]">, "params">) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  await rememberWorld(world.id);

  const campaigns = world.campaigns.filter((c) => !c.archived_at);
  const archived = world.campaigns.filter((c) => c.archived_at);

  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {world.name}
          </h1>
          <Link href={`/w/${world.id}/settings`} className="min-h-9 text-sm text-muted underline-offset-2 hover:underline">
            Settings
          </Link>
        </div>

        {world.summary === SAMPLE_MARKER && (
          <div role="note" aria-label="Sample world" className="flex flex-wrap items-center gap-3 rounded-lg bg-accent-soft px-4 py-2.5">
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-accent font-display text-sm font-bold text-accent-text">i</span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">Sample world.</span> Try anything; reset puts it back.
            </span>
            <SampleWorldButton label="Reset sample" quiet />
          </div>
        )}

        {/* First-time review fix 2: with no campaign yet, starting one is the clear first step. */}
        {campaigns.length === 0 && (
          <section aria-labelledby="first-campaign" className="flex flex-col gap-3 rounded-lg border border-accent/40 bg-accent-soft p-4 sm:p-5">
            <h2 id="first-campaign" className="text-lg font-semibold">Start your first campaign</h2>
            <p className="text-sm text-muted">
              Name it, say when you play, then start alone or with your players. Have notes already?{" "}
              <Link href={`/w/${world.id}/import`} className="text-accent underline">Import them</Link> first.
            </p>
            <Link href={`/w/${world.id}/start`} className={`${button} self-start`}>Start a campaign</Link>
          </section>
        )}

        {/* Carter's note #220: the ideas inbox had no button on the world page. */}
        <Link href={`/w/${world.id}/inbox`} className={`${card} flex flex-col gap-0.5 py-3 hover:border-accent`}>
          <span className="font-medium">Ideas inbox</span>
          <span className="text-sm text-muted">Capture an idea or a player request, develop it, and give it a home</span>
        </Link>

        {/* The setting every campaign shares: a hub with its sections as shortcuts (note #224). */}
        <section aria-labelledby="world-heading" className="flex flex-col gap-3">
          <h2 id="world-heading" className="eyebrow">The world</h2>
          <div className={`${card} flex flex-col gap-3 sm:flex-row sm:items-start`}>
            <Link href={`/w/${world.id}/build`} className="group flex shrink-0 items-center gap-3 sm:w-52 sm:flex-col sm:items-start">
              <span aria-hidden className="grid size-12 place-items-center rounded-xl bg-accent-soft text-accent">
                <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c2.4 2.6 3.5 5.6 3.5 9s-1.1 6.4-3.5 9c-2.4-2.6-3.5-5.6-3.5-9S9.6 5.6 12 3z" />
                </svg>
              </span>
              <span className="flex flex-col">
                <span className="font-semibold group-hover:underline">Worldbuilding</span>
                <span className="text-sm text-muted">Shared by every campaign</span>
              </span>
            </Link>
            <ul aria-label="Worldbuilding sections" className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
              {WORLD_SHORTCUTS.map(([key, text]) => (
                <li key={key}>
                  <Link href={`/w/${world.id}/build/${key}`} className="flex min-h-11 items-center rounded-md border border-border px-3 text-sm hover:border-accent hover:bg-surface-2 sm:min-h-9">
                    {text}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {campaigns.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="campaigns-heading">
          <h2 id="campaigns-heading" className="eyebrow">
            Campaigns
          </h2>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {campaigns.map((c) => (
              <li key={c.id} className={`${card} relative flex min-h-24 flex-col gap-1 hover:border-accent hover:bg-surface-2`}>
                {/* The whole card opens the campaign; Archive sits above the link. */}
                <Link href={`/w/${world.id}/c/${c.id}`} className="pr-16 font-semibold after:absolute after:inset-0 after:rounded-lg after:content-['']">
                  {c.name}
                </Link>
                {c.summary && <p className="line-clamp-2 text-sm text-muted">{c.summary}</p>}
                <span aria-hidden className="mt-auto text-sm font-medium text-accent">Open →</span>
                <form action={setCampaignArchived} className="absolute top-2 right-2 z-10">
                  <input type="hidden" name="campaignId" value={c.id} />
                  <input type="hidden" name="archive" value="true" />
                  <button className="min-h-9 rounded-md px-2 text-sm text-muted hover:bg-surface hover:text-text" aria-label={`Archive ${c.name}`}>
                    Archive
                  </button>
                </form>
              </li>
            ))}
            <li>
              {/* Starts setup right away; the name comes near the end, once the pitch is clear (note on #232). */}
              <AddCampaignTile worldId={world.id} />
            </li>
          </ul>
        </section>
        )}

        {archived.length > 0 && (
          <details className="text-muted">
            <summary className="cursor-pointer">
              Archived campaigns ({archived.length})
            </summary>
            <ul className="mt-2 flex flex-col gap-2">
              {archived.map((c) => (
                <li key={c.id} className="flex items-center gap-3">
                  <span>{c.name}</span>
                  <form action={setCampaignArchived}>
                    <input type="hidden" name="campaignId" value={c.id} />
                    <input type="hidden" name="archive" value="false" />
                    <button className="text-sm underline">Restore</button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        )}

      </main>
    </>
  );
}

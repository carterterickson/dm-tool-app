import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { card } from "@/components/ui/styles";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { DeleteWorld } from "@/features/sample/sample-ui";
import { CalmToggle } from "@/features/shell/calm-toggle";
import { setWorldArchived } from "@/features/worlds/actions";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Settings") };

type Props = PageProps<"/w/[worldId]/settings">;

/**
 * One page for everything that changes how the app works rather than what's in your world
 * (navigation audit, Dec 4, choice 9): AI, display, rules system, moving data in and out,
 * the trash, and archiving.
 */
export default function SettingsPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading settings…" />}>
      <Settings {...props} />
    </Suspense>
  );
}

async function Settings({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const w = `/w/${world.id}`;
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>

      <section aria-labelledby="app-h" className="flex flex-col gap-2">
        <h2 id="app-h" className="eyebrow">The app</h2>
        <ul className="flex flex-col gap-2">
          <Item href="/ai" title="AI assistant" hint="Which helpers are on, the monthly spending cap, and what gets sent" />
          <li className={`${card} flex items-center justify-between gap-3 py-3`}>
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">Calm mode</span>
              <span className="text-sm text-muted">Fewer colors and no motion, for reading at the table</span>
            </span>
            <CalmToggle withLabel className="shrink-0" />
          </li>
          <Item href="/credits" title="Credits and license" hint="The open-source license, the SRD rules and the icon and font credits" />
        </ul>
      </section>

      <section aria-labelledby="world-h" className="flex flex-col gap-2">
        <h2 id="world-h" className="eyebrow">This world: {world.name}</h2>
        <ul className="flex flex-col gap-2">
          <Item href={`${w}/build/systems`} title="Game system" hint="Which rules the app uses for stat blocks, checks and encounter math" />
          <Item href={`${w}/import`} title="Import notes" hint="Bring in Obsidian, Markdown, Google Docs or OneNote notes" />
          <Item href={`${w}/export`} title="Export" hint="Download the whole world as Markdown, JSON and files" />
          <Item href={`${w}/history`} title="Changes & trash" hint="What changed this week, and restore anything deleted" />
          <Item href={w} title="Campaigns" hint="Start, archive or restore a campaign in this world" />
        </ul>
      </section>

      {world.campaigns.some((c) => !c.archived_at) && (
        <section aria-labelledby="players-h" className="flex flex-col gap-2">
          <h2 id="players-h" className="eyebrow">Players</h2>
          <ul className="flex flex-col gap-2">
            {world.campaigns
              .filter((c) => !c.archived_at)
              .map((c) => (
                <li key={c.id} className={`${card} flex flex-wrap items-center justify-between gap-3 py-3`}>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium">Preview as a player{world.campaigns.length > 1 ? `: ${c.name}` : ""}</span>
                    <span className="text-sm text-muted">See the players&apos; portal, wiki and a character sheet the way a player sees them. Nothing you do there is saved.</span>
                  </span>
                  <span className="flex shrink-0 flex-wrap gap-2">
                    <Link href={`/w/${world.id}/c/${c.id}/players`} className="inline-flex min-h-9 items-center rounded-md border border-border px-3 text-sm hover:bg-surface-2">
                      Players page
                    </Link>
                    <a href={`/play/${c.id}/preview?as=pc`} className="inline-flex min-h-9 items-center rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:opacity-90">
                      Preview
                    </a>
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="danger-h" className="flex flex-col gap-3">
        <h2 id="danger-h" className="eyebrow">Archive or delete</h2>
        <form action={setWorldArchived} className={`${card} flex items-center justify-between gap-3 py-3`}>
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">Archive this world</span>
            <span className="text-sm text-muted">Hides it from the world list. You can bring it back from Your worlds.</span>
          </span>
          <input type="hidden" name="worldId" value={world.id} />
          <input type="hidden" name="archive" value="true" />
          <button aria-label="Archive world" className="min-h-9 shrink-0 rounded-md border border-border px-3 text-sm hover:bg-surface-2">Archive</button>
        </form>
        <DeleteWorld worldId={world.id} name={world.name} />
      </section>
    </main>
  );
}

function Item({ href, title, hint }: { href: string; title: string; hint: string }) {
  return (
    <li>
      <Link href={href} className={`${card} flex flex-col gap-0.5 py-3 hover:border-accent`}>
        <span className="font-medium">{title}</span>
        <span className="text-sm text-muted">{hint}</span>
      </Link>
    </li>
  );
}

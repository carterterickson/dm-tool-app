import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import { AppShell } from "@/features/shell/app-shell";
import { createWorld, setWorldArchived } from "@/features/worlds/actions";
import { myTables } from "@/features/players/data";
import { listWorlds } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { SampleWorldButton } from "@/features/sample/sample-ui";
import { SAMPLE_MARKER } from "@/features/sample/marker";

export const metadata: Metadata = { title: pageTitle("Worlds") };

export default function WorldsPage({ searchParams }: PageProps<"/worlds">) {
  return (
    <Suspense
      fallback={<PageSkeleton label="Loading worlds…" />}
    >
      <Worlds searchParams={searchParams} />
    </Suspense>
  );
}

async function Worlds({ searchParams }: Pick<PageProps<"/worlds">, "searchParams">) {
  const [allWorlds, tables, query] = await Promise.all([listWorlds(), myTables(), searchParams]);
  const sampleError = typeof query.sample_error === "string" ? query.sample_error : null;
  const sampleNeeded = query.sample_needed === "1";
  // Worlds I only play in (every campaign I can see is one I joined as a player) belong under /play.
  const playing = new Set(tables.map((t) => t.id));
  const worlds = allWorlds.filter((w) => w.campaigns.length === 0 || !w.campaigns.every((c) => playing.has(c.id)));
  const sample = worlds.find((w) => w.summary === SAMPLE_MARKER);
  const active = worlds.filter((w) => !w.archived_at);
  const archived = worlds.filter((w) => w.archived_at);

  return (
    <AppShell>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Your worlds</h1>

        {tables.length > 0 && (
          <Link href="/play" className={`${card} flex items-center justify-between gap-2 hover:border-accent`}>
            <span>
              <span className="font-semibold">Tables you play at</span>
              <span className="block text-sm text-muted">{tables.map((t) => t.name).join(", ")}</span>
            </span>
            <span aria-hidden>→</span>
          </Link>
        )}

        <form action={createWorld} className="flex gap-2">
          <label htmlFor="world-name" className="sr-only">
            New world name
          </label>
          <input
            id="world-name"
            name="name"
            required
            maxLength={120}
            placeholder="New world name"
            className={input}
          />
          <button className={button}>Add world</button>
        </form>

        {active.length === 0 ? (
          <EmptyState
            icon="world"
            title="Start here"
            hint={
              <span className="flex flex-col gap-2">
                <span>Name your first world above. One world holds many campaigns. Start a campaign and it walks you from a pitch to session zero, alone or with your players. Already have notes? Import them from the world&apos;s Lore page.</span>
                <Link href="/guide" className="text-accent underline">How to run a session with this tool</Link>
              </span>
            }
          />
        ) : (
          <Link href="/guide" className="self-start text-sm text-muted underline">How to run a session with this tool</Link>
        )}

        <section aria-labelledby="sample-heading" className={`${card} flex flex-col gap-2 border-dashed sm:flex-row sm:items-center sm:justify-between`}>
          <span className="flex flex-col gap-0.5">
            <span id="sample-heading" className="font-semibold">Sample world for testing</span>
            <span className="text-sm text-muted">
              {sample
                ? "A fake coastal campaign with everything filled in. Reset it any time to start clean."
                : "Load a fake coastal campaign with every kind of page filled in: lore, maps, sessions, players. Your own worlds aren't touched."}
            </span>
            {sampleNeeded && !sample && <span role="alert" className="text-sm font-semibold">That test uses the sample world. Load it here, then go back to the test.</span>}
            {sampleError && <span role="alert" className="text-sm text-bad">The sample world didn&apos;t load: {sampleError}</span>}
          </span>
          <span className="flex flex-wrap gap-2">
            {sample && <Link href={`/w/${sample.id}`} className={buttonQuiet}>Open</Link>}
            <SampleWorldButton label={sample ? "Reset sample world" : "Load sample world"} quiet={Boolean(sample)} />
          </span>
        </section>

        <ul className="grid gap-3 sm:grid-cols-2">
          {active.map((world) => {
            const campaigns = world.campaigns.filter((c) => !c.archived_at);
            return (
              <li key={world.id}>
                <Link
                  href={`/w/${world.id}`}
                  className={`${card} flex flex-col gap-1 transition hover:border-accent`}
                >
                  <h2 className="text-lg font-semibold">{world.name}</h2>
                  <p className="text-sm text-muted">
                    <span className="tabular-nums">{campaigns.length}</span>{" "}
                    {campaigns.length === 1 ? "campaign" : "campaigns"}
                    {campaigns.length > 0 &&
                      `: ${campaigns.map((c) => c.name).join(", ")}`}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>

        {archived.length > 0 && (
          <details className="text-muted">
            <summary className="cursor-pointer">
              Archived worlds ({archived.length})
            </summary>
            <ul className="mt-2 flex flex-col gap-2">
              {archived.map((world) => (
                <li key={world.id} className="flex items-center gap-3">
                  <span>{world.name}</span>
                  <form action={setWorldArchived}>
                    <input type="hidden" name="worldId" value={world.id} />
                    <input type="hidden" name="archive" value="false" />
                    <button className="text-sm underline">Restore</button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>
    </AppShell>
  );
}

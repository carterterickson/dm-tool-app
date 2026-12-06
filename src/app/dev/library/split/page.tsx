import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readFilters, readSel } from "@/features/library/browse";
import type { BrowseRow } from "@/features/library/data";
import { LibraryBrowse } from "@/features/library/library-browse";
import { LibraryPanel, libraryDetail, libraryGrid, libraryMain } from "@/features/library/library-panel";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../../m1/sample";

export const metadata: Metadata = { title: pageTitle("Library layout preview") };

const SRC = [{ id: "00000000-0000-4000-8000-000000000b01", title: "System Reference Document 5.2.1", kind: "srd" }];
const NAMES = ["Ash Wight", "Brine Hag", "Cinder Imp", "Dread Gull", "Ember Drake", "Fog Wraith", "Gloom Toad", "Harbor Shade", "Iron Crab", "Jade Serpent"];
const ROWS: BrowseRow[] = Array.from({ length: 40 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(0xd00 + i).padStart(12, "0")}`,
  kind: "creature",
  name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ""}`,
  summary: "Medium Monstrosity, Unaligned",
  cr: (i % 12) + 1,
  level: null,
  rarity: null,
  source: "SRD",
  sourceKind: "srd",
}));

/** The Library's list-and-detail layout with many rows, for screenshots and e2e. */
export default function Page({ searchParams }: PageProps<"/dev/library/split">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="library" paletteIndex={index}>
      <main className={libraryMain}>
        <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Split searchParams={searchParams} />
        </Suspense>
      </main>
    </ShellFrame>
  );
}

async function Split({ searchParams }: Pick<PageProps<"/dev/library/split">, "searchParams">) {
  const sp = await searchParams;
  const f = readFilters(sp);
  const sel = readSel(sp);
  const shown = ROWS.find((r) => r.id === sel) ?? ROWS[0];
  return (
    <div className={libraryGrid}>
      <LibraryPanel hidden={!!sel}>
        <LibraryBrowse
          f={f}
          rows={ROWS}
          total={ROWS.length * 10}
          sources={SRC}
          searchOnly={false}
          base="/dev/library/split"
          selected={sel || shown.id}
          narrow
          footer={<p className="mt-3 text-xs text-muted">Your books and the SRD notice sit here, under the results.</p>}
        />
      </LibraryPanel>
      <div className={`${sel ? "flex" : "hidden lg:flex"} ${libraryDetail}`}>
        <article className="flex min-h-[120vh] flex-col gap-2 rounded-lg border border-border bg-surface p-4">
          <h2 className="text-xl font-semibold">{shown.name}</h2>
          <p className="text-muted">{shown.summary}</p>
        </article>
      </div>
    </div>
  );
}

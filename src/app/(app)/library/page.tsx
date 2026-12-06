import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/ui/back-link";
import { Suspense } from "react";
import {
  hrefWith,
  isBrowsing,
  readFilters,
  readSel,
} from "@/features/library/browse";
import {
  browseLibrary,
  listMyBooks,
  listSources,
  searchCompendium,
} from "@/features/library/data";
import { EntryDetail } from "@/features/library/entry-detail";
import { LibraryBrowse } from "@/features/library/library-browse";
import { LibraryPanel, libraryDetail, libraryGrid, libraryMain } from "@/features/library/library-panel";
import { pageTitle } from "@/lib/site";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Library") };

export default function LibraryPage({ searchParams }: PageProps<"/library">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading library…" />}>
      <Library searchParams={searchParams} />
    </Suspense>
  );
}

async function Library({
  searchParams,
}: Pick<PageProps<"/library">, "searchParams">) {
  const sp = await searchParams;
  const f = readFilters(sp);
  const sel = readSel(sp);
  const searchOnly = !isBrowsing(f);
  const [books, sources, page] = await Promise.all([
    listMyBooks(),
    listSources(),
    searchOnly
      ? searchCompendium(f.q).then((hits) => ({
          total: hits.length,
          rows: hits.map((h) => ({
            id: h.id,
            kind: h.kind,
            name: h.name,
            summary: h.summary,
            cr: h.cr,
            level: h.level,
            rarity: null,
            source: h.source_key === "srd-5.2.1" ? "SRD" : "your library",
            sourceKind: h.source_key === "srd-5.2.1" ? "srd" : "private",
          })),
        }))
      : browseLibrary(f),
  ]);

  // Laptop shows the picked entry (or the first result) beside the list; phone shows
  // the list, or the picked entry with a way back.
  const shown = sel || page.rows[0]?.id || "";
  const links =
    "text-sm font-medium text-accent underline-offset-2 hover:underline";
  return (
    <main className={libraryMain}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Monsters, spells, items, rules</p>
          <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
        </div>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/library/queue" className={links}>
            Review queue
          </Link>
          <Link href="/library/monsters" className={links}>
            Homebrew workshop
          </Link>
          <Link href="/library/import" className={links}>
            Import from a PDF
          </Link>
        </span>
      </div>

      <div className={libraryGrid}>
        <LibraryPanel hidden={!!sel}>
          <LibraryBrowse
            f={f}
            rows={page.rows}
            total={page.total}
            sources={sources}
            searchOnly={searchOnly}
            selected={sel || shown}
            narrow
            footer={
              <div className="mt-3 flex flex-col gap-5">
                <section
                  aria-labelledby="books-heading"
                  className="flex flex-col gap-2"
                >
                  <h2 id="books-heading" className="eyebrow">
                    Your books
                  </h2>
                  {books.length === 0 ? (
                    <EmptyState
                      compact
                      icon="book"
                      title="No books yet"
                      hint="Import a stat block from a PDF to start one."
                    />
                  ) : (
                    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
                      {books.map((b) => (
                        <li
                          key={b.id}
                          className="flex justify-between px-3 py-2 text-sm"
                        >
                          <Link
                            href={`/library?book=${b.id}`}
                            className="hover:underline"
                          >
                            {b.title}
                          </Link>
                          <span className="text-muted tabular-nums">
                            {b.count} entries
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <p className="text-xs text-muted">
                  Includes material from the System Reference Document 5.2.1 by
                  Wizards of the Coast LLC, licensed under CC-BY-4.0.
                </p>
              </div>
            }
          />
        </LibraryPanel>

        <div
          className={`${sel ? "flex" : "hidden lg:flex"} ${libraryDetail}`}
        >
          {sel && (
            <BackLink
              href={hrefWith(f, { page: f.page })}
              label="Results"
              className="lg:hidden"
            />
          )}
          {shown ? (
            <Suspense
              key={shown}
              fallback={
                <div className="h-96 animate-pulse rounded-lg border border-border bg-surface" />
              }
            >
              <EntryDetail id={shown} headingLevel={2} />
            </Suspense>
          ) : (
            <EmptyState
              icon="book"
              title="Nothing to show"
              hint="Pick an entry from the list, or try fewer filters."
            />
          )}
        </div>
      </div>
    </main>
  );
}

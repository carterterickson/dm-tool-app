import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listNames, listQueue } from "@/features/library/data";
import { QueueItem, type QueuedEntry } from "@/features/library/queue-item";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Import queue") };

export default function QueuePage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Queue />
    </Suspense>
  );
}

async function Queue() {
  const [rows, creatureNames, spellNames, itemNames] = await Promise.all([
    listQueue(),
    listNames("creature"),
    listNames("spell"),
    listNames("magic_item"),
  ]);
  const entries: QueuedEntry[] = rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    pdfPage: r.pdf_page,
    bookPage: r.book_page,
    book:
      (r.content_sources as unknown as { title: string } | null)?.title ?? "",
    image: r.image,
    reads: r.reads as QueuedEntry["reads"],
  }));
  return (
    <>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            Import queue
          </h1>
          <Link
            href="/library/import/auto"
            className="text-sm text-muted underline-offset-2 hover:underline"
          >
            Import a book
          </Link>
        </div>
        {entries.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing to check. Entries the importer can&apos;t prove land here.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">
              {entries.length} entr{entries.length === 1 ? "y" : "ies"} to
              check. Tap the value the page shows; each one saves once its
              questions are answered.
            </p>
            {entries.map((e) => (
              <QueueItem
                key={e.id}
                entry={e}
                knownNames={
                  e.kind === "spell"
                    ? spellNames
                    : e.kind === "magic_item"
                      ? itemNames
                      : creatureNames
                }
              />
            ))}
          </>
        )}
      </main>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listMyBooks, listNames } from "@/features/library/data";
import { AutoImportTool } from "@/features/library/auto-import-tool";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Import a whole book") };

export default function AutoImportPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <AutoImport />
    </Suspense>
  );
}

async function AutoImport() {
  const [allBooks, creatureNames, spellNames, itemNames] = await Promise.all([
    listMyBooks(),
    listNames("creature"),
    listNames("spell"),
    listNames("magic_item"),
  ]);
  const books = allBooks.filter((b) => b.kind === "private");
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            Import a whole book
          </h1>
          <Link
            href="/library/import"
            className="text-sm text-muted underline-offset-2 hover:underline"
          >
            Pick by hand
          </Link>
        </div>
        <p className="max-w-prose text-sm text-muted">
          Open one of your books and pick the pages. Every spell, magic item and
          stat block on them is read, checked and filed into your private
          library when its numbers are proven, by the SRD or by two reads of the
          page agreeing. Anything else goes to your{" "}
          <Link href="/library/queue" className="underline underline-offset-2">
            review queue
          </Link>
          , where you tap the right value. Art on the pages (monsters, items,
          scenes) is cut out too: it goes onto the entry beside it and into your
          picture library, private to you. Keep this tab open while it runs.
        </p>
        <AutoImportTool
          books={books.map(({ id, title }) => ({ id, title }))}
          creatureNames={creatureNames}
          spellNames={spellNames}
          itemNames={itemNames}
        />
      </main>
    </>
  );
}

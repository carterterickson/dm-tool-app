import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listCreatureNames, listMyBooks } from "@/features/library/data";
import { ImportTool } from "@/features/library/import-tool";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Import from a PDF") };

export default function ImportPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Import />
    </Suspense>
  );
}

async function Import() {
  const [allBooks, knownNames] = await Promise.all([
    listMyBooks(),
    listCreatureNames(),
  ]);
  const books = allBooks.filter((b) => b.kind === "private");
  return (
    <>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            Import from a PDF
          </h1>
          <Link
            href="/library"
            className="text-sm text-muted underline-offset-2 hover:underline"
          >
            Back to library
          </Link>
        </div>
        <p className="max-w-prose text-sm text-muted">
          Open one of your own books, pick or drag a box around a stat block,
          and save it to your private library. Every number is checked against
          the game&apos;s math, and anything doubtful must be fixed or ticked
          before it saves. Only you can see what you import.
        </p>
        <p className="text-sm">
          <Link
            href="/library/import/auto"
            className="underline underline-offset-2"
          >
            Import a whole book automatically
          </Link>
          {" · "}
          <Link href="/library/queue" className="underline underline-offset-2">
            Review queue
          </Link>
        </p>
        <ImportTool
          books={books.map(({ id, title }) => ({ id, title }))}
          knownNames={knownNames}
        />
      </main>
    </>
  );
}

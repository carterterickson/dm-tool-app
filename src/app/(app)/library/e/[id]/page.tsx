import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EntryDetail } from "@/features/library/entry-detail";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Library") };

/** One Library entry (T-12.10): where a wiki mention of a creature, spell or item leads. */
export default function LibraryEntryPage(props: PageProps<"/library/e/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Entry {...props} />
    </Suspense>
  );
}

async function Entry({ params }: PageProps<"/library/e/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const detail = await EntryDetail({ id });
  if (!detail) notFound();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 lg:px-8">
      {detail}
    </main>
  );
}

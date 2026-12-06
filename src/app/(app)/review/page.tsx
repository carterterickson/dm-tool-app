import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { currentReviewConfig, isReviewer } from "@/features/review/config";
import { ReviewList } from "@/features/review/review-list";
import { loadReview } from "@/features/review/service";
import { getUser } from "@/lib/supabase/server";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Review") };

export default function ReviewPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading review list…" />}>
      <Review />
    </Suspense>
  );
}

async function Review() {
  const cfg = currentReviewConfig();
  const user = await getUser();
  // Hidden from everyone but the reviewer, players included.
  if (!isReviewer(cfg, user?.email)) notFound();
  let data: Awaited<ReturnType<typeof loadReview>> | null = null;
  let error: string | null = null;
  try {
    data = await loadReview(cfg);
  } catch (e) {
    error = e instanceof Error ? e.message : "Couldn't reach GitHub";
  }
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-6 pb-24">
      <div>
        <p className="eyebrow">For Carter</p>
        <h1 className="text-2xl font-semibold tracking-tight">Review</h1>
        <p className="text-sm text-muted">What Claude needs you to look at. Approve, or send it back with a note. Claude reads your answer from GitHub.</p>
      </div>
      {error || !data ? (
        <p role="alert" className="rounded-lg border border-bad p-4 text-sm text-bad">
          {error}
        </p>
      ) : (
        <ReviewList items={data.items} done={data.done} notes={data.notes} repo={cfg.repo} />
      )}
    </main>
  );
}

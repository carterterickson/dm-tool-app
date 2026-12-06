import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { trainerData } from "@/features/memory/data";
import { LiveQuiz } from "@/features/memory/live";
import { familiarity, generateCards, pickQuiz } from "@/features/memory/trainer";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Memory quiz") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/quiz">;

export default function QuizPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Shuffling cards…" />}>
      <QuizBody {...props} />
    </Suspense>
  );
}

async function QuizBody({ params }: Props) {
  await connection();
  const { worldId, campaignId } = await params;
  const t = await trainerData(worldId, campaignId);
  const cards = generateCards(t.sources, new Map(t.sources.map((s) => [s.id, s.name])));
  const quiz = pickQuiz(cards, t.schedules, { boost: t.boost });
  return (
    <>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Memory quiz</h1>
          <p className="text-sm text-muted">
            {quiz.dueCount} due · {quiz.newCount} new · world familiarity {familiarity(cards, t.schedules)}%
            {t.nextNumber && ` · session ${t.nextNumber} people first`}
          </p>
        </div>
        <LiveQuiz worldId={worldId} cards={quiz.cards} />
      </main>
    </>
  );
}

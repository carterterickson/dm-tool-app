import type { Metadata } from "next";
import { generateCards, pickQuiz } from "@/features/memory/trainer";
import { pageTitle } from "@/lib/site";
import { Frame, Head } from "../frame";
import { QuizPreview } from "../preview";
import { cardSources, id, schedules, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Quiz preview") };

export default function Page() {
  const cards = generateCards(cardSources, new Map(cardSources.map((s) => [s.id, s.name])));
  const quiz = pickQuiz(cards, schedules, { boost: new Set([id(10), id(70)]), now: new Date("2026-12-04T00:00:00Z") });
  return (
    <Frame>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <Head title="Memory quiz" sub={`${quiz.dueCount} due · ${quiz.newCount} new · session 6 people first`} />
        <QuizPreview worldId={W} cards={quiz.cards} />
      </div>
    </Frame>
  );
}

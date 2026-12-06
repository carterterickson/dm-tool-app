"use client";

import Link from "next/link";
import { useState } from "react";
import { button } from "@/components/ui/styles";
import { TypeBadge } from "@/features/lore/mention-textarea";
import type { ReviewRating } from "@/lib/supabase/types";
import type { Card } from "./trainer";

export type QuizCard = Card & { isNew: boolean; boosted: boolean };
export type QuizApi = { rate: (input: { worldId: string; entityId: string; key: string; rating: ReviewRating }) => Promise<unknown> };

const RATINGS: { key: ReviewRating; label: string; cls: string }[] = [
  { key: "forgot", label: "Forgot", cls: "border-bad text-bad" },
  { key: "fuzzy", label: "Fuzzy", cls: "border-warn text-warn" },
  { key: "knew", label: "Knew it", cls: "border-good text-good" },
];

/** Five-minute quiz (T-06.06.04): question, reveal, rate. Thumb-sized on a phone. */
export function Quiz({ worldId, cards, api }: { worldId: string; cards: QuizCard[]; api: QuizApi }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [tally, setTally] = useState<Record<ReviewRating, number>>({ knew: 0, fuzzy: 0, forgot: 0 });
  const [failed, setFailed] = useState(false);

  if (cards.length === 0)
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center">
        <p className="font-medium">Nothing to review right now.</p>
        <p className="text-sm text-muted">Cards come from NPC wants, faction goals, secrets and thread stakes. Fill those in and they show up here.</p>
      </div>
    );

  if (i >= cards.length)
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface p-6 text-center">
        <p className="text-lg font-semibold">Done. {cards.length} cards.</p>
        <p className="text-sm text-muted">
          Knew {tally.knew} · fuzzy {tally.fuzzy} · forgot {tally.forgot}. Forgotten cards come back in ten minutes.
        </p>
        {failed && <p className="text-sm text-bad">Some ratings didn&apos;t save. Check your connection.</p>}
        <Link href="?again=1" className={button}>Check for more</Link>
      </div>
    );

  const c = cards[i];
  const answer = (rating: ReviewRating) => {
    setTally((t) => ({ ...t, [rating]: t[rating] + 1 }));
    api.rate({ worldId, entityId: c.entityId, key: c.key, rating }).catch(() => setFailed(true));
    setShown(false);
    setI(i + 1);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>Card {i + 1} of {cards.length}</span>
        <span className="flex gap-2">
          {c.boosted && <span className="rounded bg-accent-soft px-1.5 text-xs text-text">in next prep</span>}
          {c.isNew && <span className="rounded bg-surface-2 px-1.5 text-xs">new</span>}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded bg-surface-2" aria-hidden>
        <div className="h-full bg-accent" style={{ width: `${(i / cards.length) * 100}%` }} />
      </div>
      <article className="flex min-h-64 flex-col gap-4 rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center gap-2 text-sm text-muted">
          <TypeBadge type={c.type} />
          {c.image && !shown ? <span>Name this face</span> : <Link href={`/w/${worldId}/lore/${c.entityId}`} className="hover:underline">{c.name}</Link>}
        </div>
        {c.image && (
          // eslint-disable-next-line @next/next/no-img-element -- signed Storage URL
          <img src={c.image} alt={shown ? `Portrait of ${c.name}` : "Portrait of an NPC"} className="mx-auto aspect-square w-48 rounded-lg border border-border object-cover sm:w-56" />
        )}
        <p className="text-xl font-semibold">{c.question}</p>
        {shown ? (
          <p className="border-t border-border pt-4 text-lg">{c.answer}</p>
        ) : (
          <p className="text-sm text-muted">Say it out loud, then reveal.</p>
        )}
      </article>
      {shown ? (
        <div className="grid grid-cols-3 gap-2">
          {RATINGS.map((r) => (
            <button key={r.key} type="button" onClick={() => answer(r.key)} className={`min-h-14 rounded-md border-2 bg-surface text-base font-medium ${r.cls}`}>
              {r.label}
            </button>
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => setShown(true)} className={`${button} min-h-14 text-base`} autoFocus>
          Reveal answer
        </button>
      )}
    </div>
  );
}

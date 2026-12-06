import type { StoryRow } from "@/features/sessions/prep";
import { newsSheet } from "./living";

/** "Town crier" news sheet for players (T-07.05.03). Player-safe: no secret events, no truth labels. */
export function NewsSheet({ title, rows }: { title: string; rows: StoryRow[] }) {
  const n = newsSheet(rows);
  return (
    <article className="news-sheet mx-auto flex w-full max-w-2xl flex-col gap-4 rounded-lg border-2 border-text bg-surface p-5 font-serif print:border-0 print:p-0">
      <header className="flex flex-col items-center gap-1 border-b-2 border-text pb-3 text-center">
        <h2 className="text-3xl font-bold tracking-tight uppercase sm:text-4xl">{title}</h2>
        <p className="text-xs tracking-widest text-muted uppercase">{n.when || (n.turn ? `Issue ${n.turn}` : "Latest news")} · One copper</p>
      </header>
      {n.headline ? (
        <h3 className="text-center text-2xl leading-tight font-semibold">{n.headline}</h3>
      ) : (
        <p className="text-center text-muted">No news yet. Run a world turn first.</p>
      )}
      {n.stories.length > 0 && (
        <section className="grid gap-3 sm:grid-cols-2" aria-label="Stories">
          {n.stories.map((s, i) => (
            <p key={i} className="border-t border-border pt-2 text-base leading-snug">{s}</p>
          ))}
        </section>
      )}
      {n.rumors.length > 0 && (
        <section className="flex flex-col gap-1 border-t-2 border-text pt-3" aria-label="Overheard">
          <h4 className="text-sm font-bold tracking-widest uppercase">Overheard in the taverns</h4>
          <ul className="flex flex-col gap-1 text-base italic">
            {n.rumors.map((r, i) => (
              <li key={i}>“{r}”</li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

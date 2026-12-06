import { cardSize, initials, type Card, type Tent } from "./cards";

/** Fold-in-half tent: the bottom half faces the players, the top half (upside down) faces you. */
export function TentSheet({ tents, accent = "#2a6858" }: { tents: Tent[]; accent?: string }) {
  return (
    <div className="flex flex-wrap justify-center gap-6 print:block">
      {tents.map((t) => (
        <article key={t.id} aria-label={`${t.front} tent`} className="flex h-[4.5in] w-[7in] max-w-full break-inside-avoid flex-col border border-neutral-400 bg-white text-neutral-900 print:mb-[0.3in]">
          <div className="flex flex-1 rotate-180 flex-col justify-center gap-1 px-6 text-sm">
            <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">DM side</p>
            <p className="text-lg font-semibold">{t.front}</p>
            {t.sub && <p className="text-neutral-600">{t.sub}</p>}
            {t.back.map((b) => (
              <p key={b}>{b}</p>
            ))}
          </div>
          <div className="relative border-t border-dashed border-neutral-400">
            <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-white px-2 text-[10px] text-neutral-400">fold</span>
          </div>
          <div className="flex flex-1 items-center gap-4 px-6">
            {t.image ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed storage URL, printed as is
              <img src={t.image} alt="" className="size-24 shrink-0 rounded-full border-2 object-cover" style={{ borderColor: accent }} />
            ) : (
              <span className="flex size-16 shrink-0 items-center justify-center rounded-full text-2xl font-semibold text-white" style={{ background: accent }} aria-hidden>
                {initials(t.front)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-4xl font-semibold tracking-tight">{t.front}</p>
              {t.sub && <p className="truncate text-lg text-neutral-600">{t.sub}</p>}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

/** Playing-card sized cards (2.5 × 3.5 in) for items and spells. */
export function CardSheet({ cards }: { cards: Card[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-3 print:gap-[0.1in]">
      {cards.map((c) => {
        const size = cardSize(c);
        const text = size === "tiny" ? "text-[7px] leading-[1.25]" : size === "small" ? "text-[8.5px] leading-snug" : "text-[10px] leading-snug";
        return (
          <article key={c.id} aria-label={`${c.title} card`} className="flex h-[3.5in] w-[2.5in] break-inside-avoid flex-col gap-1 overflow-hidden rounded-[6px] border-2 border-neutral-800 bg-white p-2.5 text-neutral-900">
            <header className="border-b border-neutral-300 pb-1">
              <h2 className="text-[13px] leading-tight font-bold">{c.title}</h2>
              {c.kicker && <p className="text-[9px] text-neutral-600 italic">{c.kicker}</p>}
            </header>
            {c.lines.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-2 gap-y-0.5 border-b border-neutral-300 pb-1 text-[8.5px]">
                {c.lines.map(([k, v]) => (
                  <div key={k}>
                    <dt className="font-semibold text-neutral-500 uppercase">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className={`flex-1 overflow-hidden whitespace-pre-line ${text}`}>{c.body}</div>
            {c.footer && <p className={`border-t border-neutral-300 pt-1 whitespace-pre-line ${text}`}>{c.footer}</p>}
          </article>
        );
      })}
    </div>
  );
}

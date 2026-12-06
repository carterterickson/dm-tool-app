import Link from "next/link";
import { pantheon } from "../graph";
import { Chip, Empty, EntityName, SectionHead, type WbRow } from "../ui";

/** Pantheon grid (T-02.04.02): domains, symbols, relations between gods, and their churches. */
export function PantheonView({ worldId, rows, domain, base }: { worldId: string; rows: WbRow[]; domain?: string; base: string }) {
  const { cards, domains } = pantheon(rows);
  const planes = new Map(rows.filter((r) => r.type === "plane").map((r) => [r.id, r]));
  const shown = domain ? cards.filter((c) => c.domains.includes(domain)) : cards;
  const churches = rows.filter((r) => r.type === "church");
  const orphanChurches = churches.filter((c) => !c.fields.deity || !cards.some((d) => d.id === c.fields.deity));
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SectionHead title="Gods" worldId={worldId} type="deity" count={cards.length} />
        {domains.length > 0 && (
          <nav aria-label="Domains" className="flex flex-wrap gap-1.5">
            <Link href={base} className={`rounded-full border px-2.5 py-0.5 text-sm ${!domain ? "border-accent bg-accent-soft" : "border-border text-muted"}`}>
              All
            </Link>
            {domains.map(([d, n]) => (
              <Link
                key={d}
                href={`${base}?domain=${encodeURIComponent(d)}`}
                className={`rounded-full border px-2.5 py-0.5 text-sm capitalize ${domain === d ? "border-accent bg-accent-soft" : "border-border text-muted hover:text-text"}`}
              >
                {d} <span className="text-xs">{n}</span>
              </Link>
            ))}
          </nav>
        )}
        {cards.length === 0 && <Empty>No gods yet. Add a deity with domains and a symbol; relations to other gods show up here.</Empty>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((d) => {
            const plane = d.fields.plane ? planes.get(d.fields.plane) : undefined;
            return (
              <li key={d.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <EntityName worldId={worldId} row={d} className="text-lg" />
                  {d.fields.symbol && <span className="text-right text-xs text-muted">{d.fields.symbol}</span>}
                </div>
                {d.summary && <p className="text-sm">{d.summary}</p>}
                {d.domains.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {d.domains.map((x) => (
                      <Chip key={x} tone="accent">
                        <span className="capitalize">{x}</span>
                      </Chip>
                    ))}
                  </div>
                )}
                <dl className="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1 text-sm">
                  {d.fields.temper && (
                    <>
                      <dt className="text-muted">Temper</dt>
                      <dd>{d.fields.temper}</dd>
                    </>
                  )}
                  {d.fields.wants && (
                    <>
                      <dt className="text-muted">Wants now</dt>
                      <dd>{d.fields.wants}</dd>
                    </>
                  )}
                  {d.fields.holy_days && (
                    <>
                      <dt className="text-muted">Holy days</dt>
                      <dd>{d.fields.holy_days}</dd>
                    </>
                  )}
                  {plane && (
                    <>
                      <dt className="text-muted">Home</dt>
                      <dd>
                        <EntityName worldId={worldId} row={plane} />
                      </dd>
                    </>
                  )}
                </dl>
                {d.relations.length > 0 && (
                  <div className="flex flex-wrap gap-1" aria-label="Relations">
                    {d.relations.map((r) => (
                      <Chip key={r.to} tone={r.tone as "ally" | "rival" | "plain"}>
                        {r.tone === "rival" ? "⚔ " : r.tone === "ally" ? "♥ " : ""}
                        {r.name}
                        {r.label && <span className="ml-1 opacity-80">· {r.label}</span>}
                      </Chip>
                    ))}
                  </div>
                )}
                {d.churches.length > 0 && (
                  <div className="flex flex-col gap-1 border-t border-border pt-2">
                    <h3 className="text-xs font-semibold text-muted uppercase">Worshipped by</h3>
                    {d.churches.map((c) => (
                      <div key={c.id} className="text-sm">
                        <EntityName worldId={worldId} row={c} />
                        {c.fields.ranks && <span className="ml-1 text-muted">· {c.fields.ranks.split("\n").filter(Boolean).length} ranks</span>}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Churches and cults" worldId={worldId} type="church" count={churches.length} />
        {churches.length === 0 && <Empty>No churches yet. Link one to a god and it shows under that god’s card.</Empty>}
        {orphanChurches.length > 0 && (
          <ul className="flex flex-col gap-2">
            {orphanChurches.map((c) => (
              <li key={c.id} className="rounded-md border border-border bg-surface px-3 py-2 text-sm">
                <EntityName worldId={worldId} row={c} /> <span className="text-muted">· no god linked yet</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

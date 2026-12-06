import Link from "next/link";
import { adjustedPrice, formatPrice, parseCurrency, parseInventory, parseTable, treasury } from "../economy";
import { CurrencyConverter, TreasureRoller } from "../economy-tools";
import { Chip, Empty, EntityName, SectionHead, plainMentions, type WbRow } from "../ui";

type Campaign = { id: string; name: string };

/** Currency, shops, treasure tables and the party's loot log (F-02.09). */
export function EconomyView({
  worldId,
  rows,
  campaigns,
  campaignId,
  sessionNumber,
  preview,
  base,
}: {
  base: string;
  worldId: string;
  rows: WbRow[];
  campaigns: Campaign[];
  campaignId?: string;
  sessionNumber?: number;
  preview?: boolean;
}) {
  const setting = rows.find((r) => r.type === "setting");
  const coins = parseCurrency(setting?.fields.currency);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const shops = rows.filter((r) => r.type === "shop");
  const tables = rows.filter((r) => r.type === "treasure_table").sort((a, b) => (a.fields.tier ?? "").localeCompare(b.fields.tier ?? "") || a.name.localeCompare(b.name));
  const pcs = rows.filter((r) => r.type === "pc" && (!campaignId || r.campaign_id === campaignId));
  const loot = rows.filter((r) => r.type === "loot" && (!campaignId || r.campaign_id === campaignId));
  const purse = treasury(loot, coins);
  const sorted = [...loot].sort((a, b) => Number(b.fields.session || 0) - Number(a.fields.session || 0));

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="eyebrow">Coins</h2>
          <CurrencyConverter coins={coins} />
          {!setting?.fields.currency && <p className="text-xs text-muted">Using 5e coins. Set your own in World rules → Currency.</p>}
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="eyebrow">Party treasury</h2>
            {campaigns.length > 1 && (
              <nav aria-label="Campaign" className="flex gap-1">
                {campaigns.map((c) => (
                  <Link key={c.id} href={`${base}?campaign=${c.id}`} className={`rounded-full border px-2 py-0.5 text-xs ${c.id === campaignId ? "border-accent bg-accent-soft" : "border-border text-muted"}`}>
                    {c.name}
                  </Link>
                ))}
              </nav>
            )}
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
            <p className="text-2xl font-semibold tracking-tight">{formatPrice(purse.total, coins)}</p>
            <p className="text-sm text-muted">Held loot with a value. Shared coin: {formatPrice(purse.party, coins)}</p>
            {purse.byHolder.size > 0 && (
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {[...purse.byHolder].map(([pcId, v]) => (
                  <li key={pcId}>
                    {byId.get(pcId)?.name ?? "Unknown"}: <span className="font-mono">{formatPrice(v, coins)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Shops" worldId={worldId} type="shop" count={shops.length} />
        {shops.length === 0 && <Empty>No shops yet. One line per item: “Rope (50 ft) | 1 gp | 5”. The price modifier marks everything up or down.</Empty>}
        <ul className="grid gap-3 lg:grid-cols-2">
          {shops.map((s) => {
            const inv = parseInventory(s.fields.inventory, coins);
            const owner = s.fields.owner ? byId.get(s.fields.owner) : undefined;
            const where = s.fields.where ? byId.get(s.fields.where) : undefined;
            const markup = Number(s.fields.markup);
            return (
              <li key={s.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EntityName worldId={worldId} row={s} className="text-lg" />
                  <div className="flex gap-1">
                    {markup > 0 && markup !== 100 && <Chip tone={markup > 100 ? "rival" : "ally"}>{markup > 100 ? `+${markup - 100}%` : `−${100 - markup}%`}</Chip>}
                    {s.status && s.status !== "open" && <Chip>{s.status}</Chip>}
                  </div>
                </div>
                <p className="text-sm text-muted">
                  {[owner && `Run by ${owner.name}`, where && `in ${where.name}`, s.fields.restock && `Restocks: ${s.fields.restock}`].filter(Boolean).join(" · ") || s.summary}
                </p>
                {inv.length > 0 && (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted">
                        <th className="py-1 font-normal">Item</th>
                        <th className="py-1 text-right font-normal">Price</th>
                        <th className="w-12 py-1 text-right font-normal">Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inv.map((l, i) => (
                        <tr key={i} className={`border-t border-border ${l.stock === 0 ? "text-muted line-through" : ""}`}>
                          <td className="py-1 pr-2">{plainMentions(l.item)}</td>
                          <td className="py-1 text-right font-mono whitespace-nowrap">
                            {l.price !== null ? formatPrice(adjustedPrice(l.price, s.fields.markup), coins) : l.priceText || "—"}
                          </td>
                          <td className="py-1 text-right font-mono">{l.stock ?? "∞"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Treasure tables" worldId={worldId} type="treasure_table" count={tables.length} />
        {tables.length === 0 && <Empty>No treasure tables yet. Paste rows like “01-30 | 2d6 × 10 gp”; dice in results are rolled for you.</Empty>}
        <ul className="grid gap-3 md:grid-cols-2">
          {tables.map((t) => {
            const parsed = parseTable(t.fields.rows);
            return (
              <li key={t.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EntityName worldId={worldId} row={t} />
                  {t.fields.tier && <Chip>Tier {t.fields.tier}</Chip>}
                </div>
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted">{parsed.length} rows</summary>
                  <ul className="mt-1 flex flex-col">
                    {parsed.map((r, i) => (
                      <li key={i} className="flex gap-3 border-t border-border py-0.5">
                        <span className="w-14 shrink-0 font-mono text-muted">{r.min === r.max ? r.min : `${r.min}–${r.max}`}</span>
                        <span>{plainMentions(r.result)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
                <TreasureRoller worldId={worldId} table={t} campaignId={campaignId} pcs={pcs} sessionNumber={sessionNumber} preview={preview} />
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Loot log" worldId={worldId} type="loot" campaignId={campaignId} count={loot.length} />
        {loot.length === 0 ? (
          <Empty>Nothing logged yet. Roll a treasure table above or add loot by hand.</Empty>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-3 py-2 font-normal">Session</th>
                  <th className="px-3 py-2 font-normal">What</th>
                  <th className="px-3 py-2 font-normal">Who</th>
                  <th className="px-3 py-2 text-right font-normal">Value</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((l) => (
                  <tr key={l.id} className={`border-t border-border ${l.status && l.status !== "held" ? "text-muted" : ""}`}>
                    <td className="px-3 py-1.5 font-mono">{l.fields.session || "—"}</td>
                    <td className="px-3 py-1.5">
                      <Link href={`/w/${worldId}/lore/${l.id}`} className="hover:underline">
                        {l.name}
                      </Link>
                      {l.status && l.status !== "held" && <span className="ml-1 text-xs">({l.status})</span>}
                    </td>
                    <td className="px-3 py-1.5">{l.fields.who ? (byId.get(l.fields.who)?.name ?? "?") : "Party"}</td>
                    <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">{l.fields.value || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

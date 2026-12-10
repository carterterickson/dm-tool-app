import { getPack } from "@/features/systems";
import { formatPrice, parseCurrency } from "../economy";
import { Chip, Empty, EntityName, SectionHead, plainMentions, type WbRow } from "../ui";

export function quickRules(rows: WbRow[]) {
  return rows.filter((r) => r.type === "house_rule" && r.fields.quick === "yes" && r.status !== "retired");
}

/** Compact house-rules card for the cockpit side panel (T-02.05.02, T-05.04.05). */
export function HouseRulesQuickRef({ worldId, rows }: { worldId: string; rows: WbRow[] }) {
  const quick = quickRules(rows);
  if (!quick.length) return null;
  return (
    <section aria-label="House rules" className="flex flex-col gap-1 rounded-md border border-border bg-surface p-3">
      <h2 className="text-xs font-semibold text-muted uppercase">House rules</h2>
      <ul className="flex flex-col gap-1 text-sm">
        {quick.map((r) => (
          <li key={r.id}>
            <a href={`/w/${worldId}/lore/${r.id}`} className="font-medium hover:underline">
              {r.name}
            </a>
            {r.summary && <span className="text-muted"> · {r.summary}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const hardness = (v: string | undefined) => {
  const n = Number((v ?? "").slice(0, 1));
  return n >= 1 && n <= 5 ? n : null;
};

/** World rules, magic systems and house rules (F-02.05). */
export function RulesView({ worldId, rows }: { worldId: string; rows: WbRow[] }) {
  const setting = rows.find((r) => r.type === "setting");
  const magic = rows.filter((r) => r.type === "magic");
  const house = rows.filter((r) => r.type === "house_rule");
  const coins = parseCurrency(setting?.fields.currency);
  const pack = getPack(setting?.fields.system);
  const topics = [...new Set(house.map((h) => h.fields.topic || "other"))].sort();
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="eyebrow">Basics</h2>
          {!setting && (
            <a href={`/w/${worldId}/lore/new?type=setting&name=World%20rules`} className="text-sm text-accent underline">
              Set up world rules
            </a>
          )}
        </div>
        <div className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2">
          <Fact label="Game system" value={pack.name} />
          <Fact label="Technology" value={setting?.fields.tech} />
          <Fact label="Travel" value={setting?.fields.travel} />
          <Fact label="Currency" value={coins.map((c) => `${c.abbr} = ${formatPrice(c.worth, [coins[0]])}`).join(" · ")} />
          {setting?.fields.laws && (
            <div className="sm:col-span-2">
              <Fact label="Laws everyone knows" value={plainMentions(setting.fields.laws)} />
            </div>
          )}
          {setting && (
            <a href={`/w/${worldId}/lore/${setting.id}/edit`} className="text-sm text-accent underline sm:col-span-2">
              Edit world rules
            </a>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="Magic" worldId={worldId} type="magic" count={magic.length} />
        {magic.length === 0 && <Empty>No magic system yet. Say who can use it, what it costs and what’s forbidden, and rulings stay consistent.</Empty>}
        <ul className="grid gap-3 md:grid-cols-2">
          {magic.map((m) => {
            const h = hardness(m.fields.hardness);
            return (
              <li key={m.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <EntityName worldId={worldId} row={m} className="text-lg" />
                  {m.status && <Chip>{m.status}</Chip>}
                </div>
                {m.summary && <p>{m.summary}</p>}
                {h && (
                  <div className="flex flex-col gap-1" aria-label={`Hardness ${h} of 5`}>
                    <div className="flex justify-between text-xs text-muted">
                      <span>Soft</span>
                      <span>Hard</span>
                    </div>
                    <div className="relative h-2 rounded-full bg-surface-2">
                      <div className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent" style={{ left: `${(h - 1) * 25}%` }} />
                    </div>
                  </div>
                )}
                <dl className="grid grid-cols-[6.5rem_1fr] gap-x-2 gap-y-1 text-sm">
                  {[
                    ["Source", m.fields.source],
                    ["Who", m.fields.who],
                    ["Costs", m.fields.costs],
                    ["Forbidden", m.fields.forbidden],
                    ["Commoners", m.fields.commoners],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted">{k}</dt>
                        <dd className="whitespace-pre-line">{plainMentions(v)}</dd>
                      </div>
                    ))}
                </dl>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHead title="House rules" worldId={worldId} type="house_rule" count={house.length} />
        {house.length === 0 && <Empty>No house rules yet. Mark one “Show on the Run screen” and it sits next to the initiative tracker.</Empty>}
        {topics.map((t) => (
          <div key={t} className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold text-muted capitalize">{t}</h3>
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
              {house
                .filter((h) => (h.fields.topic || "other") === t)
                .map((h) => (
                  <li key={h.id} className={`flex flex-col gap-0.5 px-3 py-2 ${h.status === "retired" ? "opacity-60" : ""}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <EntityName worldId={worldId} row={h} />
                      {h.fields.quick === "yes" && h.status !== "retired" && <Chip tone="accent">On the Run screen</Chip>}
                      {h.status && h.status !== "active" && <Chip>{h.status}</Chip>}
                    </div>
                    {h.summary && <p className="text-sm">{h.summary}</p>}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}

function Fact({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-muted">{label}</span>
      <span className={value ? "" : "text-muted"}>{value || "Not set"}</span>
    </div>
  );
}

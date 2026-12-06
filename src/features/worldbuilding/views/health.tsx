import Link from "next/link";
import { typeDef } from "@/features/lore/registry";
import { isThin, orphans, promptsFor, thinUpcoming, type Link as EntityLink } from "../health";
import { Chip, Empty, EntityName, SectionHead, type WbRow } from "../ui";

/** World health panel (F-02.11): thin entries for next session, orphans, prompts, contradictions. */
export function HealthView({ worldId, rows, links, upcoming }: { worldId: string; rows: WbRow[]; links: EntityLink[]; upcoming: string[] }) {
  const up = new Set(upcoming);
  const soon = thinUpcoming(rows, up);
  const alone = orphans(rows, links);
  const thin = rows.filter((r) => !up.has(r.id) && isThin(r) && !["inbox", "calendar", "setting", "loot", "mood", "contradiction", "lore"].includes(r.type));
  const clashes = rows.filter((r) => r.type === "contradiction");
  const open = clashes.filter((c) => c.status !== "resolved");
  const byId = new Map(rows.map((r) => [r.id, r]));
  const card = (r: WbRow, why: string) => (
    <li key={r.id} className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EntityName worldId={worldId} row={r} />
        <Chip>{why}</Chip>
      </div>
      <ul className="flex flex-col gap-0.5 text-sm text-muted">
        {promptsFor(r.type)
          .slice(0, 2)
          .map((p) => (
            <li key={p}>→ {p}</li>
          ))}
      </ul>
      <Link href={`/w/${worldId}/lore/${r.id}/edit`} className="self-start text-sm text-accent underline">
        Fill it in
      </Link>
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Thin, needed soon", soon.length],
          ["Thin, other", thin.length],
          ["Not linked to anything", alone.length],
          ["Open contradictions", open.length],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-border bg-surface p-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className={`text-2xl font-semibold ${v ? "" : "text-good"}`}>{v}</dd>
          </div>
        ))}
      </dl>

      <section className="flex flex-col gap-2">
        <h2 className="eyebrow">Needed next session</h2>
        {soon.length === 0 ? (
          <Empty>{up.size ? "Everything linked from your next session's prep has at least two details. Nice." : "Link entries with @ in your next session's prep and thin ones show up here first."}</Empty>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">{soon.map((r) => card(r, "in next prep"))}</ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="eyebrow">Not linked to anything</h2>
        {alone.length === 0 ? (
          <Empty>Every entry links somewhere.</Empty>
        ) : (
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-lg border border-border bg-surface p-3 text-sm">
            {alone.slice(0, 40).map((r) => (
              <li key={r.id}>
                <EntityName worldId={worldId} row={r} />
              </li>
            ))}
            {alone.length > 40 && <li className="text-muted">+{alone.length - 40} more</li>}
          </ul>
        )}
      </section>

      {thin.length > 0 && (
        <details className="flex flex-col gap-2">
          <summary className="cursor-pointer eyebrow">Other thin entries ({thin.length})</summary>
          <ul className="mt-2 grid gap-2 md:grid-cols-2">{thin.slice(0, 20).map((r) => card(r, typeDef(r.type).label))}</ul>
        </details>
      )}

      <section className="flex flex-col gap-2">
        <SectionHead title="Contradictions" worldId={worldId} type="contradiction" count={clashes.length} />
        {clashes.length === 0 && <Empty>Spot two facts that clash? Log them here and settle it later.</Empty>}
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {clashes.map((c) => {
            const a = c.fields.a ? byId.get(c.fields.a) : undefined;
            const b = c.fields.b ? byId.get(c.fields.b) : undefined;
            return (
              <li key={c.id} className={`flex flex-col gap-0.5 px-3 py-2 ${c.status === "resolved" ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EntityName worldId={worldId} row={c} />
                  <Chip tone={c.status === "resolved" ? "ally" : "rival"}>{c.status || "open"}</Chip>
                </div>
                {(a || b) && (
                  <p className="text-sm text-muted">
                    {a?.name ?? "?"} vs {b?.name ?? "?"}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

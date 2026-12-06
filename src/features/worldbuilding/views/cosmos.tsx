import { cosmosLayout } from "../graph";
import { Chip, Empty, EntityName, SectionHead, plainMentions, type WbRow } from "../ui";

const KIND_COLOR: Record<string, string> = {
  material: "var(--accent)",
  transitive: "var(--pc)",
  inner: "var(--warn)",
  demiplane: "var(--text-muted)",
  outer: "var(--foe)",
  other: "var(--text-muted)",
};

/** Cosmology diagram (T-02.10.02): planes in rings, lines for connections, gods by their home plane. */
export function CosmosView({ worldId, rows }: { worldId: string; rows: WbRow[] }) {
  const planes = rows.filter((r) => r.type === "plane");
  const deities = rows.filter((r) => r.type === "deity");
  const { nodes, edges, rings } = cosmosLayout(planes);
  const pos = new Map(nodes.map((n) => [n.id, n]));
  const godsOn = (id: string) => deities.filter((d) => d.fields.plane === id);
  const kinds = [...new Set(nodes.map((n) => n.kind))];

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <SectionHead title="Planes" worldId={worldId} type="plane" count={planes.length} />
        {planes.length === 0 ? (
          <Empty>No planes yet. Add the world you play in as a “material” plane, then the places beyond it. Link planes with @ in “Connected to”.</Empty>
        ) : (
          <figure className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-2 sm:p-4">
            <svg viewBox="-140 -40 1280 1110" role="img" aria-label={`Cosmology: ${planes.length} planes, ${edges.length} connections`} className="mx-auto w-full max-w-[640px]">
              {rings.map((r) => (
                <circle key={r} cx={500} cy={500} r={r} fill="none" stroke="var(--text-muted)" strokeOpacity={0.35} strokeWidth={3} strokeDasharray="10 12" />
              ))}
              {edges.map((e) => {
                const a = pos.get(e.from)!;
                const b = pos.get(e.to)!;
                return (
                  <line key={`${e.from}-${e.to}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--text-muted)" strokeWidth={5} strokeOpacity={0.6}>
                    {e.label && <title>{e.label}</title>}
                  </line>
                );
              })}
              {nodes.map((n) => {
                const gods = godsOn(n.id).length;
                const r = n.ring === 0 ? 56 : 42;
                return (
                  <a key={n.id} href={`/w/${worldId}/lore/${n.id}`}>
                    <title>{`${n.name} (${n.kind})${gods ? `, home of ${gods} god${gods > 1 ? "s" : ""}` : ""}`}</title>
                    <circle cx={n.x} cy={n.y} r={r} fill="var(--surface)" stroke={KIND_COLOR[n.kind] ?? KIND_COLOR.other} strokeWidth={6} />
                    {gods > 0 && (
                      <text x={n.x} y={n.y + 12} textAnchor="middle" fontSize={34} fill="var(--dm-only)">
                        {"✦".repeat(Math.min(3, gods))}
                      </text>
                    )}
                    <text x={n.x} y={n.y + r + 42} textAnchor="middle" fontSize={40} fontWeight={600} fill="var(--text)" paintOrder="stroke" stroke="var(--surface)" strokeWidth={10}>
                      {n.name.length > 18 ? `${n.name.slice(0, 17)}…` : n.name}
                    </text>
                  </a>
                );
              })}
            </svg>
            <figcaption className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
              {kinds.map((k) => (
                <span key={k} className="inline-flex items-center gap-1 capitalize">
                  <span className="inline-block size-2.5 rounded-full border-2" style={{ borderColor: KIND_COLOR[k] ?? KIND_COLOR.other }} />
                  {k}
                </span>
              ))}
              <span className="inline-flex items-center gap-1">
                <span className="text-dm-only">✦</span> a god lives here
              </span>
            </figcaption>
          </figure>
        )}
      </section>

      {planes.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {planes.map((p) => {
            const gods = godsOn(p.id);
            const links = edges
              .filter((e) => e.from === p.id || e.to === p.id)
              .map((e) => ({ other: planes.find((x) => x.id === (e.from === p.id ? e.to : e.from)), label: e.label }));
            return (
              <li key={p.id} className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EntityName worldId={worldId} row={p} />
                  <span className="flex gap-1">
                    {p.fields.kind && <Chip>{p.fields.kind}</Chip>}
                    {p.status && <Chip>{p.status}</Chip>}
                  </span>
                </div>
                {p.summary && <p className="text-sm">{p.summary}</p>}
                {p.fields.traits && <p className="text-sm whitespace-pre-line text-muted">{plainMentions(p.fields.traits)}</p>}
                {links.length > 0 && (
                  <p className="text-sm">
                    <span className="text-muted">Connects to: </span>
                    {links.map((l, i) => (
                      <span key={l.other?.id ?? i}>
                        {i > 0 && ", "}
                        {l.other?.name}
                        {l.label && <span className="text-muted"> ({l.label})</span>}
                      </span>
                    ))}
                  </p>
                )}
                {gods.length > 0 && (
                  <p className="text-sm">
                    <span className="text-muted">Gods here: </span>
                    {gods.map((g, i) => (
                      <span key={g.id}>
                        {i > 0 && ", "}
                        <EntityName worldId={worldId} row={g} />
                      </span>
                    ))}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

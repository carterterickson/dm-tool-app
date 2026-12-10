"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FamilyTreeView } from "./family-tree";
import { attitudeText, RelationshipForm } from "./relationship-form";
import type { RelInput } from "./relationship-actions";
import {
  KINDS,
  focusLayout,
  layout,
  placeLabels,
  relationEdges,
  reverseLabel,
  tone,
  type Kind,
  type RelRow,
  type TableRel,
} from "./relations";

const TYPE_LABEL: Record<string, string> = {
  npc: "NPCs",
  pc: "PCs",
  faction: "Factions",
  deity: "Gods",
};
const NODE: Record<string, string> = {
  npc: "var(--color-accent)",
  pc: "var(--color-good)",
  faction: "var(--color-warn)",
  deity: "var(--color-muted)",
};
const LINE: Record<string, string> = {
  rival: "var(--color-bad)",
  ally: "var(--color-good)",
  other: "var(--color-muted)",
};

/** Relationship graph (T-01.05.03): filter by kind and type, click a node to see its ties. */
export function RelationGraph({
  worldId,
  rows,
  focus,
  preview,
  links = [],
  onAdd,
  onRemove,
}: {
  worldId: string;
  rows: RelRow[];
  focus?: string;
  preview?: boolean;
  links?: TableRel[];
  onAdd?: (input: RelInput) => Promise<TableRel>;
  onRemove?: (worldId: string, id: string) => Promise<void>;
}) {
  const [table, setTable] = useState(links);
  const all = useMemo(() => relationEdges(rows, table), [rows, table]);
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | undefined>(focus);
  const [showLonely, setShowLonely] = useState(false);
  const [view, setView] = useState<"graph" | "family">("graph");

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const edges = all.filter(
    (e) =>
      (!kinds.length || kinds.includes(e.kind)) &&
      (!types.length ||
        (types.includes(byId.get(e.from)!.type) &&
          types.includes(byId.get(e.to)!.type))),
  );
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));
  const nodes = rows.filter(
    (r) =>
      linked.has(r.id) ||
      (showLonely && (!types.length || types.includes(r.type))),
  );
  const key = nodes.map((n) => n.id).join(",") + "|" + edges.length;
  const pos = useMemo(
    () =>
      new Map(
        layout(
          nodes.map((n) => n.id),
          edges,
        ).map((p) => [p.id, p]),
      ),
    // Layout is costly; redo it only when the visible nodes or edge count change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const near = picked
    ? new Set(
        edges
          .filter((e) => e.from === picked || e.to === picked)
          .flatMap((e) => [e.from, e.to]),
      )
    : null;
  // With someone picked, show only them and their ties, spread out so every label fits.
  const centre = picked && near && near.size > 1 && pos.has(picked) ? picked : undefined;
  const shown = centre ? focusLayout(centre, [...near!].filter((id) => id !== centre), pos) : pos;
  const drawnNodes = centre ? nodes.filter((n) => near!.has(n.id)) : nodes;
  const drawnEdges = centre ? edges.filter((e) => e.from === centre || e.to === centre) : edges;
  const pickedRow = picked ? byId.get(picked) : undefined;
  const ties = picked
    ? edges
        .filter((e) => e.from === picked || e.to === picked)
        .map((e) =>
          e.from === picked
            ? { other: e.to, label: e.label, kind: e.kind, edge: e }
            : { other: e.from, label: e.reverse ?? reverseLabel(e.label), kind: e.kind, edge: e },
        )
    : [];
  // Tie labels for the picked entry, placed beside their lines and drawn on top.
  const pickedEdges = picked ? edges.filter((e) => e.from === picked || e.to === picked) : [];
  const chips = placeLabels(
    pickedEdges.flatMap((e) => {
      const a = shown.get(e.from);
      const b = shown.get(e.to);
      return a && b ? [{ a, b, text: e.label, edge: e }] : [];
    }),
    drawnNodes.flatMap((n) => {
      const p = shown.get(n.id);
      return p ? [{ x: p.x, y: p.y, name: n.name, faded: !near?.has(n.id) }] : [];
    }),
    drawnEdges.flatMap((e) => {
      const a = shown.get(e.from);
      const b = shown.get(e.to);
      return a && b ? [{ a, b, faded: e.from !== picked && e.to !== picked }] : [];
    }),
  );
  const usedKinds = new Set(all.map((e) => e.kind));
  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  const familyRoot = picked ?? all.find((e) => e.kind === "family")?.from;

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex gap-1 self-start rounded-lg border border-border p-1"
        role="group"
        aria-label="View"
      >
        {(["graph", "family"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={`min-h-9 rounded-md px-3 text-sm ${view === v ? "bg-accent-soft font-semibold" : "text-muted"}`}
          >
            {v === "graph" ? "Graph" : "Family tree"}
          </button>
        ))}
      </div>
      {view === "family" ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="fam-pick" className="text-sm font-medium">
              Family of
            </label>
            <select
              id="fam-pick"
              className="min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm"
              value={familyRoot ?? ""}
              onChange={(e) => setPicked(e.target.value || undefined)}
            >
              <option value="">Pick someone</option>
              {rows
                .filter(
                  (r) =>
                    r.type === "npc" || r.type === "pc" || r.type === "deity",
                )
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </select>
          </div>
          <FamilyTreeView
            worldId={worldId}
            rows={rows}
            edges={all}
            root={familyRoot}
            preview={preview}
          />
        </>
      ) : (
        <>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Relationship kinds"
          >
            {KINDS.filter((k) => usedKinds.has(k.key)).map((k) => (
              <button
                key={k.key}
                type="button"
                aria-pressed={kinds.includes(k.key)}
                onClick={() => setKinds(toggle(kinds, k.key))}
                className={`min-h-9 rounded-full border px-3 text-sm ${kinds.includes(k.key) ? "border-accent bg-accent-soft font-medium" : "border-border text-muted"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Entry types"
          >
            {Object.entries(TYPE_LABEL).map(([t, l]) => (
              <button
                key={t}
                type="button"
                aria-pressed={types.includes(t)}
                onClick={() => setTypes(toggle(types, t))}
                className={`flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${types.includes(t) ? "border-accent bg-accent-soft font-medium" : "border-border text-muted"}`}
              >
                <span
                  aria-hidden
                  className="size-2.5 rounded-full"
                  style={{ background: NODE[t] }}
                />
                {l}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={showLonely}
                onChange={(e) => setShowLonely(e.target.checked)}
              />
              Show entries with no ties
            </label>
          </div>

          {nodes.length === 0 ? (
            <p className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">
              No relationships yet. On an NPC or PC, fill in Relationships with
              one line per tie, like “@Ilse sister”, or set Member of.
            </p>
          ) : (
            <div className="relative overflow-hidden rounded-lg border border-border bg-surface">
              {centre && pickedRow && (
                <div className="absolute top-2 left-2 flex flex-wrap items-center gap-2 rounded-md bg-surface/90 px-2 py-1 text-sm">
                  <span className="text-muted">{pickedRow.name}&apos;s ties</span>
                  <button type="button" className="font-medium text-accent underline" onClick={() => setPicked(undefined)}>
                    Show the whole web
                  </button>
                </div>
              )}
              <svg
                viewBox="0 0 1000 700"
                role="img"
                aria-label={`Relationship graph: ${nodes.length} entries, ${edges.length} relationships`}
                className="h-auto w-full"
              >
                {drawnEdges.map((e, i) => {
                  const a = shown.get(e.from);
                  const b = shown.get(e.to);
                  if (!a || !b) return null;
                  const dim =
                    near &&
                    !(
                      near.has(e.from) &&
                      near.has(e.to) &&
                      (e.from === picked || e.to === picked)
                    );
                  return (
                    <g key={i} opacity={dim ? 0.15 : 1}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={LINE[tone(e)]}
                        strokeWidth={2.5}
                        strokeDasharray={
                          e.kind === "membership" ? "6 5" : undefined
                        }
                      />
                    </g>
                  );
                })}
                {drawnNodes.map((n) => {
                  const p = shown.get(n.id);
                  if (!p) return null;
                  const dim = near && !near.has(n.id) && n.id !== picked;
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${p.x} ${p.y})`}
                      opacity={dim ? 0.18 : 1}
                      className="cursor-pointer"
                      onClick={() =>
                        setPicked(picked === n.id ? undefined : n.id)
                      }
                    >
                      <circle
                        r={n.id === picked ? 18 : 14}
                        fill={NODE[n.type] ?? "var(--color-muted)"}
                        stroke="var(--color-surface)"
                        strokeWidth={3}
                      />
                      <text
                        y={38}
                        textAnchor="middle"
                        fontSize={24}
                        fontWeight={n.id === picked ? 700 : 500}
                        fill="var(--color-text)"
                        paintOrder="stroke"
                        stroke="var(--color-surface)"
                        strokeWidth={5}
                      >
                        {n.name.length > 22
                          ? `${n.name.slice(0, 21)}…`
                          : n.name}
                      </text>
                    </g>
                  );
                })}
                {chips.map((c, i) => {
                  const e = pickedEdges[i];
                  return (
                    <g key={`chip-${i}`} pointerEvents="none" data-testid="tie-label">
                      {c.far && (
                        <line
                          x1={c.anchor.x}
                          y1={c.anchor.y}
                          x2={Math.min(Math.max(c.anchor.x, c.x), c.x + c.w)}
                          y2={Math.min(Math.max(c.anchor.y, c.y), c.y + c.h)}
                          stroke={LINE[tone(e)]}
                          strokeWidth={1.5}
                          strokeDasharray="3 4"
                        />
                      )}
                      <rect
                        x={c.x}
                        y={c.y}
                        width={c.w}
                        height={c.h}
                        rx={10}
                        fill="var(--color-surface-2)"
                        stroke={LINE[tone(e)]}
                        strokeWidth={1.5}
                      />
                      {c.lines.map((l, j) => (
                        <text
                          key={j}
                          x={c.x + c.w / 2}
                          y={c.y + 5 + 17 + j * 23}
                          textAnchor="middle"
                          fontSize={17}
                          fill="var(--color-text)"
                        >
                          {l}
                        </text>
                      ))}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="rel-pick" className="text-sm font-medium">
              Focus on
            </label>
            <select
              id="rel-pick"
              className="min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm"
              value={picked ?? ""}
              onChange={(e) => setPicked(e.target.value || undefined)}
            >
              <option value="">Everyone</option>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          {pickedRow && (
            <section
              aria-label={`Ties of ${pickedRow.name}`}
              className="rounded-lg border border-border bg-surface p-3 text-sm"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{pickedRow.name}</h2>
                <Link
                  href={`/w/${worldId}/lore/${pickedRow.id}`}
                  className="text-muted underline"
                >
                  Open
                </Link>
              </div>
              {ties.length === 0 ? (
                <p className="text-muted">No ties with the current filters.</p>
              ) : (
                <ul className="mt-1 flex flex-col gap-0.5">
                  {ties.map((t, i) => (
                    <li key={i}>
                      <span className="text-muted">{t.label}:</span>{" "}
                      <Link
                        href={`/w/${worldId}/lore/${t.other}`}
                        className="hover:underline"
                      >
                        {byId.get(t.other)?.name}
                      </Link>
                      {t.edge.source === "table" && (
                        <span className="text-muted">
                          {" "}
                          · {attitudeText(t.edge.attitude ?? 0)}
                          {t.edge.since ? ` · since ${t.edge.since}` : ""}
                          {t.edge.note ? ` · ${t.edge.note}` : ""}
                          {onRemove && t.edge.id && (
                            <button
                              type="button"
                              className="ml-2 underline"
                              aria-label={`Remove tie with ${byId.get(t.other)?.name}`}
                              onClick={async () => {
                                const id = t.edge.id!;
                                await onRemove(worldId, id);
                                setTable((list) => list.filter((x) => x.id !== id));
                              }}
                            >
                              Remove
                            </button>
                          )}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {onAdd && (
            <RelationshipForm
              worldId={worldId}
              rows={rows}
              from={picked}
              onAdd={async (input) => {
                const row = await onAdd(input);
                setTable((list) => [...list, row]);
                setPicked(row.from_id);
                return row;
              }}
            />
          )}

          <details>
            <summary className="cursor-pointer text-sm text-muted">
              All relationships as a list ({edges.length})
            </summary>
            <ul
              aria-label="Relationships"
              className="mt-2 flex flex-col gap-0.5 text-sm"
            >
              {edges.map((e, i) => (
                <li key={i}>
                  {byId.get(e.from)?.name}{" "}
                  <span className="text-muted">→ {e.label} →</span>{" "}
                  {byId.get(e.to)?.name}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

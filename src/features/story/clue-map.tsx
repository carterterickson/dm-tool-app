import type { StoryRow } from "@/features/sessions/prep";
import { clueMap } from "./living";

const tone: Record<string, string> = { found: "stroke-good", lost: "stroke-muted", unfound: "stroke-accent" };
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Node map of where clues sit and what they lead to (T-03.05.05). Each clue is a labeled
 * row inside its place box with an arrow to its conclusion. Scrolls sideways on phones.
 */
export function ClueMap({ rows }: { rows: StoryRow[] }) {
  const width = 760;
  const { nodes, edges, height } = clueMap(rows, { width });
  if (edges.length === 0) return <p className="text-sm text-muted">Link clues to conclusions to see the map.</p>;
  const at = new Map(nodes.map((n) => [n.id, n]));
  const placeW = 300;
  const endW = 230;
  return (
    <div className="relative overflow-x-auto rounded-lg border border-border bg-surface p-2">
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`Clue map: ${edges.length} clues across ${nodes.length} places and conclusions`} className="max-w-none">
        <defs>
          <marker id="clue-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" className="fill-muted" />
          </marker>
        </defs>
        {nodes.map((n) =>
          n.kind === "place" ? (
            <g key={n.id}>
              <rect x={n.x} y={n.y} width={placeW} height={n.h} rx={6} className="fill-surface-2 stroke-border" strokeWidth={1.5} />
              <text x={n.x + 10} y={n.y + 18} className="fill-text text-[12px] font-semibold">
                ⌂ {cut(n.label, 36)}
              </text>
            </g>
          ) : (
            <g key={n.id}>
              <rect x={n.x - endW} y={n.y} width={endW} height={n.h} rx={6} className={n.warn ? "fill-surface stroke-warn" : "fill-accent-soft stroke-accent"} strokeWidth={1.5} />
              <text x={n.x - endW + 10} y={n.y + 22} className="fill-text text-[12px]">
                ? {cut(n.label, 30)}
              </text>
            </g>
          ),
        )}
        {edges.map((e) => {
          const a = at.get(e.from)!;
          const b = at.get(e.to)!;
          const x1 = a.x + placeW;
          const x2 = b.x - endW;
          const y2 = b.y + 18;
          const mx = (x1 + x2) / 2;
          return (
            <g key={e.id}>
              <circle cx={a.x + 14} cy={e.port - 4} r={3.5} className={e.status === "found" ? "fill-good" : e.status === "lost" ? "fill-muted" : "fill-accent"} />
              <text x={a.x + 24} y={e.port} className={`text-[11px] ${e.status === "unfound" ? "fill-text" : "fill-muted"} ${e.status === "found" ? "line-through" : ""}`}>
                {cut(e.label, 38)}
              </text>
              <path
                d={`M ${x1} ${e.port - 4} C ${mx} ${e.port - 4}, ${mx} ${y2}, ${x2} ${y2}`}
                className={`fill-none ${tone[e.status] ?? "stroke-accent"}`}
                strokeWidth={2}
                strokeDasharray={e.status === "lost" ? "4 4" : undefined}
                markerEnd="url(#clue-arrow)"
              >
                <title>{`${e.label} (${e.status})`}</title>
              </path>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

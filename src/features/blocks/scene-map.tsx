"use client";

// The top-down area map on a scene-like block (Carter's picture note on #400: "a top-down,
// bird's-eye-view map … so I don't have to read 'tree' above a box"). Every kind is drawn as what
// it is; names only show on hover. Numbered spots are the block's sections.

import type { PointerEvent as ReactPointerEvent, ReactNode, Ref } from "react";
import { isArea, KIND_LABEL, MAP_H, MAP_W, type Feature, type FeatureKind, type Scene } from "./scene";

/** Something on the map the editor can grab: a feature, a section's spot, or a thing's token. */
export type MapItem = { t: "f" | "s" | "th"; i: number; j?: number };
export const itemKey = (m: MapItem) => `${m.t}:${m.i}${m.j === undefined ? "" : `:${m.j}`}`;

const v = (name: string) => `var(--m-${name})`;

/** A little deterministic jitter, so rubble and tufts don't all look the same. */
const rnd = (seed: number) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

function across(w: number, h: number, step: number, draw: (at: number, long: number, short: number, horizontal: boolean) => ReactNode) {
  const horizontal = w >= h;
  const long = horizontal ? w : h;
  const short = horizontal ? h : w;
  const out: ReactNode[] = [];
  for (let at = -long / 2 + step; at < long / 2 - step / 3; at += step) out.push(draw(at, long, short, horizontal));
  return out;
}

/** One feature, drawn in a box centred on 0,0. */
function Shape({ f, seed }: { f: Feature; seed: number }): ReactNode {
  const { w, h } = f;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const m = Math.min(w, h);
  const line = (key: string | number, a: [number, number], b: [number, number], stroke: string, sw = 0.5, dash?: string) => (
    <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" />
  );
  const cross = (stroke: string, step: number, sw = 0.4) =>
    across(w, h, step, (at, _l, short, hor) => (hor ? line(at, [at, -short / 2], [at, short / 2], stroke, sw) : line(at, [-short / 2, at], [short / 2, at], stroke, sw)));
  switch (f.k as FeatureKind) {
    case "water":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={m * 0.25} fill={v("water")} />
          {[0.3, 0.55, 0.8].map((p, i) => {
            const y = y0 + h * p;
            const sx = x0 + w * (0.12 + rnd(seed + i) * 0.2);
            const len = Math.min(w * 0.4, 30);
            return <path key={i} d={`M${sx} ${y} q${len / 4} -1.6 ${len / 2} 0 t${len / 2} 0`} fill="none" stroke={v("water-line")} strokeWidth={0.6} strokeLinecap="round" />;
          })}
        </g>
      );
    case "building":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.8} fill={v("roof")} stroke={v("roof-line")} strokeWidth={0.8} />
          {w >= h ? line("ridge", [x0 + h / 2, 0], [-x0 - h / 2, 0], v("roof-line"), 0.8) : line("ridge", [0, y0 + w / 2], [0, -y0 - w / 2], v("roof-line"), 0.8)}
          {w >= h
            ? [line("a", [x0, y0], [x0 + h / 2, 0], v("roof-line"), 0.6), line("b", [x0, -y0], [x0 + h / 2, 0], v("roof-line"), 0.6), line("c", [-x0, y0], [-x0 - h / 2, 0], v("roof-line"), 0.6), line("d", [-x0, -y0], [-x0 - h / 2, 0], v("roof-line"), 0.6)]
            : [line("a", [x0, y0], [0, y0 + w / 2], v("roof-line"), 0.6), line("b", [-x0, y0], [0, y0 + w / 2], v("roof-line"), 0.6), line("c", [x0, -y0], [0, -y0 - w / 2], v("roof-line"), 0.6), line("d", [-x0, -y0], [0, -y0 - w / 2], v("roof-line"), 0.6)]}
        </g>
      );
    case "floor":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} fill={v("floor")} stroke={v("ink")} strokeWidth={1.2} />
          {Array.from({ length: Math.floor(w / 8) }, (_, i) => line(`v${i}`, [x0 + (i + 1) * 8, y0], [x0 + (i + 1) * 8, -y0], v("floor-line"), 0.3))}
          {Array.from({ length: Math.floor(h / 8) }, (_, i) => line(`h${i}`, [x0, y0 + (i + 1) * 8], [-x0, y0 + (i + 1) * 8], v("floor-line"), 0.3))}
        </g>
      );
    case "road":
      return <rect x={x0} y={y0} width={w} height={h} rx={m / 2} fill={v("road")} stroke={v("road-line")} strokeWidth={0.4} strokeDasharray="2 2" />;
    case "pier":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} fill={v("wood")} stroke={v("wood-line")} strokeWidth={0.6} />
          {cross(v("wood-line"), 3, 0.3)}
        </g>
      );
    case "bridge":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} fill={v("wood")} stroke={v("wood-line")} strokeWidth={0.6} />
          {cross(v("wood-line"), 2.5, 0.3)}
          {w >= h
            ? [line("r1", [x0, y0 + 0.8], [-x0, y0 + 0.8], v("ink"), 0.8), line("r2", [x0, -y0 - 0.8], [-x0, -y0 - 0.8], v("ink"), 0.8)]
            : [line("r1", [x0 + 0.8, y0], [x0 + 0.8, -y0], v("ink"), 0.8), line("r2", [-x0 - 0.8, y0], [-x0 - 0.8, -y0], v("ink"), 0.8)]}
        </g>
      );
    case "grass":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={m * 0.35} fill={v("leaf")} opacity={0.35} />
          {Array.from({ length: Math.min(30, Math.round((w * h) / 90)) }, (_, i) => {
            const px = x0 + 3 + rnd(seed * 7 + i) * (w - 6);
            const py = y0 + 3 + rnd(seed * 13 + i) * (h - 6);
            return <path key={i} d={`M${px - 1} ${py + 1} l1 -2 l1 2`} fill="none" stroke={v("leaf-dark")} strokeWidth={0.4} strokeLinecap="round" />;
          })}
        </g>
      );
    case "sand":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={m * 0.4} fill={v("sand")} />
          {Array.from({ length: Math.min(40, Math.round((w * h) / 50)) }, (_, i) => (
            <circle key={i} cx={x0 + 2 + rnd(seed * 3 + i) * (w - 4)} cy={y0 + 2 + rnd(seed * 5 + i) * (h - 4)} r={0.3} fill={v("sand-dot")} />
          ))}
        </g>
      );
    case "wall":
      return <rect x={x0} y={y0} width={w} height={h} fill={v("ink")} rx={0.4} />;
    case "rubble":
      return (
        <g>
          {Array.from({ length: 7 }, (_, i) => {
            const px = x0 + rnd(seed + i * 3) * w;
            const py = y0 + rnd(seed + i * 5) * h;
            const s = 1 + rnd(seed + i) * Math.min(3, m / 4);
            return <path key={i} d={`M${px - s} ${py} l${s * 0.6} ${-s * 0.8} l${s * 1.2} ${s * 0.2} l${s * 0.2} ${s} l${-s} ${s * 0.4}z`} fill={v("rock")} stroke={v("rock-line")} strokeWidth={0.3} />;
          })}
        </g>
      );
    case "tree": {
      const r = m / 2;
      return (
        <g>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const a = (i / 7) * Math.PI * 2 + seed;
            return <circle key={i} cx={Math.cos(a) * r * 0.58} cy={Math.sin(a) * r * 0.58} r={r * 0.44} fill={v("leaf-dark")} />;
          })}
          <circle r={r * 0.62} fill={v("leaf")} />
          {[0, 1, 2].map((i) => {
            const a = (i / 3) * Math.PI * 2 + seed * 2;
            return <circle key={i} cx={Math.cos(a) * r * 0.3} cy={Math.sin(a) * r * 0.3} r={r * 0.3} fill={v("leaf")} stroke={v("leaf-dark")} strokeWidth={0.3} />;
          })}
          <circle cx={-r * 0.22} cy={-r * 0.25} r={r * 0.2} fill={v("leaf-light")} />
        </g>
      );
    }
    case "pine": {
      const r = m / 2;
      const pts = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const d = i % 2 ? r * 0.55 : r;
        return `${Math.cos(a) * d},${Math.sin(a) * d}`;
      }).join(" ");
      return (
        <g>
          <polygon points={pts} fill={v("pine")} />
          <circle r={r * 0.18} fill={v("trunk")} />
        </g>
      );
    }
    case "bush":
      return (
        <g>
          {[[-0.25, 0.1], [0.2, -0.15], [0.15, 0.25]].map(([a, b], i) => (
            <circle key={i} cx={a * w} cy={b * h} r={m * 0.32} fill={i === 1 ? v("leaf-light") : v("leaf")} />
          ))}
        </g>
      );
    case "rock":
      return <path d={`M${x0} ${h * 0.1} L${x0 + w * 0.25} ${y0} L${w * 0.2} ${y0 + h * 0.05} L${-x0} ${-h * 0.05} L${w * 0.25} ${-y0} L${-w * 0.25} ${-y0 + h * 0.02}Z`} fill={v("rock")} stroke={v("rock-line")} strokeWidth={0.5} strokeLinejoin="round" />;
    case "barrel":
      return (
        <g>
          <ellipse rx={w / 2} ry={h / 2} fill={v("wood")} stroke={v("ink")} strokeWidth={0.5} />
          <ellipse rx={w * 0.33} ry={h * 0.33} fill="none" stroke={v("wood-line")} strokeWidth={0.4} />
        </g>
      );
    case "crate":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} fill={v("wood")} stroke={v("ink")} strokeWidth={0.5} />
          {line(1, [x0, y0], [-x0, -y0], v("wood-line"), 0.5)}
          {line(2, [-x0, y0], [x0, -y0], v("wood-line"), 0.5)}
        </g>
      );
    case "table":
      return Math.abs(w - h) < 2 ? (
        <circle r={m / 2} fill={v("wood")} stroke={v("ink")} strokeWidth={0.5} />
      ) : (
        <rect x={x0} y={y0} width={w} height={h} rx={1} fill={v("wood")} stroke={v("ink")} strokeWidth={0.5} />
      );
    case "chair":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.6} fill={v("wood")} stroke={v("ink")} strokeWidth={0.4} />
          <rect x={x0} y={y0} width={w} height={h * 0.25} fill={v("wood-line")} />
        </g>
      );
    case "stall": {
      const n = Math.max(3, Math.round(w / 3));
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.6} fill={v("cloth-light")} stroke={v("ink")} strokeWidth={0.5} />
          {Array.from({ length: n }, (_, i) => (i % 2 ? null : <rect key={i} x={x0 + (i * w) / n} y={y0} width={w / n} height={h * 0.72} fill={v("cloth")} />))}
          <rect x={x0} y={y0 + h * 0.72} width={w} height={h * 0.28} fill={v("wood")} stroke={v("ink")} strokeWidth={0.4} />
        </g>
      );
    }
    case "boat":
      return (
        <g>
          <path d={`M${x0} 0 Q${x0 + w * 0.15} ${y0} ${x0 + w * 0.4} ${y0} L${-x0 - w * 0.08} ${y0} Q${-x0} ${y0} ${-x0} 0 Q${-x0} ${-y0} ${-x0 - w * 0.08} ${-y0} L${x0 + w * 0.4} ${-y0} Q${x0 + w * 0.15} ${-y0} ${x0} 0Z`} fill={v("wood")} stroke={v("ink")} strokeWidth={0.6} />
          {[0.35, 0.6].map((p, i) => line(i, [x0 + w * p, y0 + 0.8], [x0 + w * p, -y0 - 0.8], v("wood-line"), 0.7))}
        </g>
      );
    case "fire":
      return (
        <g>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return <circle key={i} cx={Math.cos(a) * m * 0.42} cy={Math.sin(a) * m * 0.42} r={m * 0.1} fill={v("rock")} stroke={v("rock-line")} strokeWidth={0.2} />;
          })}
          <circle r={m * 0.3} fill={v("fire")} />
          <circle r={m * 0.15} fill={v("fire-core")} />
        </g>
      );
    case "lantern":
      return (
        <g>
          <circle r={m * 0.9} fill={v("fire-core")} opacity={0.3} />
          <circle r={m * 0.3} fill={v("fire-core")} stroke={v("ink")} strokeWidth={0.4} />
        </g>
      );
    case "statue":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.6} fill={v("stone")} stroke={v("rock-line")} strokeWidth={0.5} />
          <circle r={m * 0.18} cy={-h * 0.08} fill={v("rock-line")} />
          <path d={`M${-w * 0.25} ${h * 0.25} Q0 ${-h * 0.05} ${w * 0.25} ${h * 0.25}`} fill="none" stroke={v("rock-line")} strokeWidth={0.8} />
        </g>
      );
    case "well":
      return (
        <g>
          <circle r={m / 2} fill={v("stone")} stroke={v("rock-line")} strokeWidth={0.6} />
          <circle r={m * 0.3} fill={v("water")} stroke={v("water-line")} strokeWidth={0.3} />
        </g>
      );
    case "door":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} fill={v("wood")} stroke={v("ink")} strokeWidth={0.4} />
          <path d={`M${x0} ${-y0} A${w} ${w} 0 0 0 ${-x0} ${-y0 + w}`} fill="none" stroke={v("ink")} strokeWidth={0.3} strokeDasharray="1 1" transform={`translate(0 0)`} />
        </g>
      );
    case "stairs":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} fill={v("stone")} stroke={v("ink")} strokeWidth={0.5} />
          {(() => {
            const n = Math.max(3, Math.round(h / 1.8)) - 1;
            return Array.from({ length: n }, (_, i) => line(i, [x0, y0 + ((i + 1) * h) / (n + 1)], [-x0, y0 + ((i + 1) * h) / (n + 1)], v("rock-line"), 0.4));
          })()}
          <path d={`M0 ${-y0 - 1.5} L0 ${y0 + 1.5} M-1.2 ${y0 + 2.7} L0 ${y0 + 1.5} L1.2 ${y0 + 2.7}`} fill="none" stroke={v("ink")} strokeWidth={0.4} />
        </g>
      );
    case "altar":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.5} fill={v("stone")} stroke={v("rock-line")} strokeWidth={0.6} />
          <rect x={-w * 0.12} y={y0} width={w * 0.24} height={h} fill={v("cloth")} />
          <circle cx={-w * 0.32} r={m * 0.12} fill={v("fire-core")} />
          <circle cx={w * 0.32} r={m * 0.12} fill={v("fire-core")} />
        </g>
      );
    case "bed":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.6} fill={v("cloth-light")} stroke={v("ink")} strokeWidth={0.5} />
          <rect x={x0 + w * 0.15} y={y0 + h * 0.06} width={w * 0.7} height={h * 0.18} rx={0.8} fill={v("floor")} stroke={v("ink")} strokeWidth={0.3} />
          <rect x={x0} y={y0 + h * 0.4} width={w} height={h * 0.6} rx={0.6} fill={v("cloth")} />
        </g>
      );
    case "tent":
      return (
        <g>
          <path d={`M0 ${y0} L${-x0} 0 L0 ${-y0} L${x0} 0Z`} fill={v("cloth")} stroke={v("ink")} strokeWidth={0.5} />
          {line(1, [0, y0], [0, -y0], v("ink"), 0.4)}
          {line(2, [x0, 0], [-x0, 0], v("cloth-light"), 0.4)}
        </g>
      );
    case "cart":
      return (
        <g>
          <rect x={x0 + w * 0.3} y={y0 - 0.6} width={w * 0.14} height={1.6} fill={v("ink")} />
          <rect x={x0 + w * 0.3} y={-y0 - 1} width={w * 0.14} height={1.6} fill={v("ink")} />
          <rect x={x0 + w * 0.1} y={y0 + h * 0.12} width={w * 0.9} height={h * 0.76} fill={v("wood")} stroke={v("ink")} strokeWidth={0.5} />
          {line(1, [x0, -1], [x0 + w * 0.1, -1], v("ink"), 0.5)}
          {line(2, [x0, 1], [x0 + w * 0.1, 1], v("ink"), 0.5)}
        </g>
      );
    case "chest":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.5} fill={v("wood")} stroke={v("ink")} strokeWidth={0.5} />
          <rect x={-w * 0.08} y={y0} width={w * 0.16} height={h} fill={v("fire-core")} opacity={0.8} />
        </g>
      );
    case "pillar":
      return <circle r={m / 2} fill={v("stone")} stroke={v("ink")} strokeWidth={0.6} />;
    case "pew":
      return (
        <g>
          <rect x={x0} y={y0} width={w} height={h} rx={0.4} fill={v("wood")} stroke={v("ink")} strokeWidth={0.4} />
          {w >= h ? line(1, [x0, y0 + h * 0.2], [-x0, y0 + h * 0.2], v("wood-line"), 0.6) : line(1, [x0 + w * 0.2, y0], [x0 + w * 0.2, -y0], v("wood-line"), 0.6)}
        </g>
      );
    case "bones":
      return (
        <g stroke={v("bone")} strokeLinecap="round">
          {[[-0.3, -0.2, 0.2, 0.1], [-0.1, 0.25, 0.35, -0.15], [-0.35, 0.2, -0.05, 0.3]].map(([a, b, c, d], i) => (
            <line key={i} x1={a * w} y1={b * h} x2={c * w} y2={d * h} strokeWidth={Math.max(0.6, m * 0.16)} />
          ))}
          <circle cx={w * 0.25} cy={h * 0.2} r={m * 0.18} fill={v("bone")} stroke="none" />
        </g>
      );
  }
  return null;
}

const GROUND: Record<string, string> = { grass: "g-grass", dirt: "g-dirt", stone: "g-stone", wood: "g-wood", sand: "g-sand", snow: "g-snow", cave: "g-cave" };

/**
 * The map. Read-only in Run (spots are buttons that open a section); the Prep editor passes
 * `onGrab` to drag things around and `selected` to outline the one being edited.
 */
export function SceneMap({
  scene,
  active,
  onPick,
  onGrab,
  selected,
  svgRef,
  className = "",
  label = "Map of the area",
  tokens = true,
}: {
  scene: Scene;
  active?: number;
  onPick?: (i: number) => void;
  onGrab?: (item: MapItem, e: ReactPointerEvent<SVGGElement>) => void;
  selected?: string | null;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
  label?: string;
  /** Show NPC and object tokens that have a place on the map. */
  tokens?: boolean;
}) {
  // Areas first (water, floors, roads), then things on top, in the order they were added.
  const order = scene.features.map((f, i) => ({ f, i })).sort((a, b) => Number(isArea(b.f.k)) - Number(isArea(a.f.k)) || (a.f.k === "wall" ? 1 : 0) - (b.f.k === "wall" ? 1 : 0));
  const grab = (item: MapItem) => (onGrab ? { onPointerDown: (e: ReactPointerEvent<SVGGElement>) => onGrab(item, e), style: { cursor: "move" } } : {});
  const box = (f: Feature, key: string) =>
    selected === key && (
      <rect x={-f.w / 2 - 1} y={-f.h / 2 - 1} width={f.w + 2} height={f.h + 2} fill="none" stroke="var(--accent)" strokeWidth={0.7} strokeDasharray="2 1.2" pointerEvents="none" />
    );
  return (
    <svg ref={svgRef} viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label={label} className={`scene-map block h-auto w-full touch-none select-none ${className}`} preserveAspectRatio="xMidYMid meet">
      <rect width={MAP_W} height={MAP_H} fill={v(GROUND[scene.ground] ?? "g-grass")} />
      {order.map(({ f, i }) => {
        const key = itemKey({ t: "f", i });
        return (
          <g key={key} transform={`translate(${f.x} ${f.y}) rotate(${f.r})`} {...grab({ t: "f", i })} data-kind={f.k}>
            <title>{KIND_LABEL[f.k]}</title>
            <Shape f={f} seed={i + 1} />
            {box(f, key)}
          </g>
        );
      })}
      {tokens &&
        scene.sections.flatMap((s, i) =>
          s.things.map((t, j) => {
            if (!t.at) return null;
            const key = itemKey({ t: "th", i, j });
            const npc = t.kind !== "object";
            return (
              <g key={key} transform={`translate(${t.at[0]} ${t.at[1]})`} {...grab({ t: "th", i, j })} opacity={active === undefined || active === i ? 1 : 0.55}>
                <title>{t.name}</title>
                {npc ? <circle r={3.6} fill={t.kind === "creature" ? v("foe") : v("npc")} stroke={v("token-line")} strokeWidth={0.6} /> : <rect x={-3} y={-3} width={6} height={6} transform="rotate(45)" fill={v("object")} stroke={v("token-line")} strokeWidth={0.6} />}
                <text textAnchor="middle" dominantBaseline="central" fontSize={3.8} fontWeight={700} fill={v("token-text")} pointerEvents="none">
                  {t.name.replace(/^(the|old|lady|lord|sir)\s+/i, "").charAt(0).toUpperCase()}
                </text>
                {selected === key && <circle r={5.5} fill="none" stroke="var(--accent)" strokeWidth={0.7} strokeDasharray="2 1.2" />}
              </g>
            );
          }),
        )}
      {scene.sections.map((s, i) => {
        const key = itemKey({ t: "s", i });
        const on = active === i;
        const pick = onPick && !onGrab;
        return (
          <g
            key={key}
            transform={`translate(${s.x} ${s.y})`}
            {...grab({ t: "s", i })}
            {...(pick
              ? {
                  role: "button",
                  tabIndex: 0,
                  "aria-label": `Section ${i + 1}: ${s.name}`,
                  "aria-pressed": on,
                  onClick: () => onPick(i),
                  onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(i)),
                  style: { cursor: "pointer" },
                  className: "outline-none [&:focus-visible>circle]:stroke-[var(--accent)]",
                }
              : {})}
          >
            <title>{`${i + 1}. ${s.name}`}</title>
            <circle r={6.5} fill={on ? "var(--lifeline)" : v("spot")} stroke={on ? "var(--lifeline-text)" : v("spot-line")} strokeWidth={0.8} />
            <text textAnchor="middle" dominantBaseline="central" fontSize={7} fontWeight={700} fill={on ? "var(--lifeline-text)" : v("spot-text")} pointerEvents="none">
              {i + 1}
            </text>
            {selected === key && <circle r={8.5} fill="none" stroke="var(--accent)" strokeWidth={0.7} strokeDasharray="2 1.2" />}
          </g>
        );
      })}
    </svg>
  );
}

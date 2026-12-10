// Battle map state: tokens, fog of war and pings (F-08.03, F-08.04). Pure reducer, unit-tested.
// Fog is an ordered list of reveal/hide shapes over a fully covered map. The last shape that
// covers a point decides whether it is revealed, so "hide" can re-cover part of a room.

import type { CombatState } from "@/features/combat/combat";
import { order } from "@/features/combat/combat";
import { distToSegment, pointInPolygon, snapArea, snapToken, type Grid, type Pt } from "./geometry";

export type FogShape =
  | { kind: "poly"; points: Pt[] }
  | { kind: "brush"; points: Pt[]; radius: number };
export type FogOp = FogShape & { id: string; op: "reveal" | "hide"; label?: string };

export type Token = {
  id: string;
  name: string;
  /** Center, image pixels. */
  x: number;
  y: number;
  /** Width in grid cells. */
  cells: number;
  side: "pc" | "foe" | "ally" | "object";
  color?: string;
  /** Signed or object URL of a portrait/token image. */
  img?: string;
  assetId?: string;
  /** Hidden tokens never reach the TV. */
  hidden?: boolean;
  /** Combatant id in the tracker, for HP ring and initiative glow. */
  combatantId?: string;
};

/** A named part of the map (a room) that can be revealed or hidden in one click (T-08.04.02). */
export type FogArea = { id: string; label: string; points: Pt[]; entityId?: string };

/** The digital whiteboard (T-08.03.06). Drawings show on the TV unless dmOnly. */
export type Drawing =
  | { id: string; kind: "free" | "line"; points: Pt[]; color: string; dmOnly?: boolean }
  | { id: string; kind: "rect" | "circle"; a: Pt; b: Pt; color: string; dmOnly?: boolean }
  | { id: string; kind: "text"; at: Pt; text: string; color: string; size: number; dmOnly?: boolean };

/** A built map's grid: cell size in pixels and cell shape. */
export type Layout = { px: number; shape: "hex" | "square" };

export type MapState = {
  tokens: Token[];
  fog: { enabled: boolean; ops: FogOp[] };
  areas: FogArea[];
  drawings: Drawing[];
  /** Built maps only: the grid these positions are laid out for, so a redrawn picture moves them exactly once. */
  layout?: Layout;
  /** A fight run on a map outside a session (prep or practice). In a session the fight lives with Run. */
  fight?: CombatState;
};

export const emptyMapState = (): MapState => ({ tokens: [], fog: { enabled: true, ops: [] }, areas: [], drawings: [] });

export function readMapState(raw: unknown): MapState {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<MapState>;
  return {
    tokens: Array.isArray(s.tokens) ? s.tokens.filter((t) => t && typeof t.id === "string") : [],
    fog: {
      enabled: s.fog?.enabled !== false,
      ops: Array.isArray(s.fog?.ops) ? s.fog.ops.filter((o) => o && (o.kind === "poly" || o.kind === "brush")) : [],
    },
    areas: Array.isArray(s.areas) ? s.areas.filter((a) => a && Array.isArray(a.points) && a.points.length >= 3) : [],
    drawings: Array.isArray(s.drawings) ? s.drawings.filter((d) => d && typeof d.id === "string" && typeof d.kind === "string") : [],
    ...(s.fight && typeof s.fight === "object" && Array.isArray(s.fight.combatants) ? { fight: s.fight } : {}),
    ...(s.layout && typeof s.layout.px === "number" && s.layout.px > 0 && (s.layout.shape === "hex" || s.layout.shape === "square") ? { layout: { px: s.layout.px, shape: s.layout.shape } } : {}),
  };
}

export type MapAction =
  | { type: "fog"; op: FogOp }
  | { type: "fog-undo" }
  | { type: "fog-reset"; revealAll?: boolean }
  | { type: "fog-toggle"; enabled: boolean }
  | { type: "token-add"; token: Token }
  | { type: "token-move"; id: string; to: Pt; grid: Grid }
  | { type: "token-update"; id: string; patch: Partial<Token> }
  | { type: "token-remove"; id: string }
  | { type: "area-add"; area: FogArea }
  | { type: "area-update"; id: string; patch: Partial<Omit<FogArea, "id">> }
  | { type: "area-remove"; id: string }
  | { type: "area-fog"; id: string; op: "reveal" | "hide" }
  | { type: "draw"; drawing: Drawing }
  | { type: "draw-undo" }
  | { type: "draw-clear" }
  | { type: "replace"; state: MapState }
  | { type: "fight"; fight: CombatState | null };

const MAX_OPS = 400;

export function reduceMap(s: MapState, a: MapAction): MapState {
  switch (a.type) {
    case "fog":
      if (a.op.kind === "poly" && a.op.points.length < 3) return s;
      if (a.op.kind === "brush" && a.op.points.length < 1) return s;
      return { ...s, fog: { ...s.fog, ops: [...s.fog.ops, a.op].slice(-MAX_OPS) } };
    case "fog-undo":
      return { ...s, fog: { ...s.fog, ops: s.fog.ops.slice(0, -1) } };
    case "fog-reset":
      return { ...s, fog: { enabled: !a.revealAll, ops: [] } };
    case "fog-toggle":
      return { ...s, fog: { ...s.fog, enabled: a.enabled } };
    case "token-add":
      return { ...s, tokens: [...s.tokens, a.token] };
    case "token-move":
      return {
        ...s,
        tokens: s.tokens.map((t) => (t.id === a.id ? { ...t, ...snapToken(a.grid, a.to, t.cells) } : t)),
      };
    case "token-update":
      return { ...s, tokens: s.tokens.map((t) => (t.id === a.id ? { ...t, ...a.patch, id: t.id } : t)) };
    case "token-remove":
      return { ...s, tokens: s.tokens.filter((t) => t.id !== a.id) };
    case "area-add":
      return a.area.points.length < 3 ? s : { ...s, areas: [...s.areas, a.area] };
    case "area-update":
      return { ...s, areas: s.areas.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) };
    case "area-remove":
      return { ...s, areas: s.areas.filter((x) => x.id !== a.id) };
    case "area-fog": {
      const area = s.areas.find((x) => x.id === a.id);
      if (!area) return s;
      return reduceMap(s, { type: "fog", op: { id: newId("f"), op: a.op, kind: "poly", points: area.points, label: area.label } });
    }
    case "draw":
      return { ...s, drawings: [...s.drawings, a.drawing].slice(-300) };
    case "draw-undo":
      return { ...s, drawings: s.drawings.slice(0, -1) };
    case "draw-clear":
      return { ...s, drawings: [] };
    case "replace":
      return a.state;
    case "fight": {
      if (a.fight) return { ...s, fight: a.fight };
      const rest = { ...s };
      delete rest.fight;
      return rest;
    }
  }
}

export function shapeContains(shape: FogShape, p: Pt): boolean {
  if (shape.kind === "poly") return pointInPolygon(p, shape.points);
  const pts = shape.points;
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= shape.radius;
  for (let i = 1; i < pts.length; i++) if (distToSegment(p, pts[i - 1], pts[i]) <= shape.radius) return true;
  return false;
}

/** Whether an area is fully revealed right now (checks its corners and center). */
export function areaRevealed(fog: MapState["fog"], area: FogArea): boolean {
  const c = area.points.reduce((m, p) => ({ x: m.x + p.x / area.points.length, y: m.y + p.y / area.points.length }), { x: 0, y: 0 });
  return isRevealed(fog, c);
}

/** Whether players can see this point. */
export function isRevealed(fog: MapState["fog"], p: Pt): boolean {
  if (!fog.enabled) return true;
  for (let i = fog.ops.length - 1; i >= 0; i--) if (shapeContains(fog.ops[i], p)) return fog.ops[i].op === "reveal";
  return false;
}

let n = 0;
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(n++).toString(36)}`;

const SIDE_COLOR: Record<Token["side"], string> = { pc: "#3b6fd1", ally: "#2f8f6a", foe: "#b23a3a", object: "#8a7a5c" };
export const tokenColor = (t: Pick<Token, "side" | "color">) => t.color ?? SIDE_COLOR[t.side];

/**
 * Places every combatant without a token in a tidy block starting at `at` (T-08.03.04).
 * PCs and allies go in one row, foes in the next.
 */
export function tokensFromCombat(state: MapState, combat: CombatState, grid: Grid, at: Pt): Token[] {
  const have = new Set(state.tokens.map((t) => t.combatantId).filter(Boolean));
  const missing = order(combat).filter((c) => !have.has(c.id) && !c.dead);
  const rows: Record<string, number> = { friend: 0, foe: 0 };
  return missing.map((c) => {
    const lane = c.side === "foe" ? "foe" : "friend";
    const i = rows[lane]++;
    const center = { x: at.x + i * grid.size, y: at.y + (lane === "foe" ? 2 : 0) * grid.size };
    return {
      id: newId("t"),
      name: c.name,
      ...snapToken(grid, center, 1),
      cells: 1,
      side: c.side,
      combatantId: c.id,
    };
  });
}

/** HP band shown to players: never exact numbers. */
export function hpBand(hp: number, max: number): "healthy" | "bloodied" | "down" {
  if (hp <= 0) return "down";
  return hp <= max / 2 ? "bloodied" : "healthy";
}

/**
 * The same state on a redrawn picture: every position goes through `move`, brush radii and text
 * sizes are times k, so tokens, fog and drawings stay on their cells.
 */
export function remapMapState(s: MapState, move: (p: Pt) => Pt, k: number): MapState {
  return {
    ...s,
    tokens: s.tokens.map((t) => ({ ...t, ...move({ x: t.x, y: t.y }) })),
    fog: { ...s.fog, ops: s.fog.ops.map((o) => (o.kind === "brush" ? { ...o, points: o.points.map(move), radius: o.radius * k } : { ...o, points: o.points.map(move) })) },
    areas: s.areas.map((a) => ({ ...a, points: a.points.map(move) })),
    drawings: s.drawings.map((d) => ("at" in d ? { ...d, at: move(d.at), size: d.size * k } : "a" in d ? { ...d, a: move(d.a), b: move(d.b) } : { ...d, points: d.points.map(move) })),
  };
}

/** The same state on a picture drawn at a different scale (same grid shape). */
export function scaleMapState(s: MapState, k: number): MapState {
  if (k === 1 || !Number.isFinite(k) || k <= 0) return s;
  return remapMapState(s, (q) => ({ x: q.x * k, y: q.y * k }), k);
}

/**
 * Builder rooms are redrawn on every save, so a link the DM made (a fog area tied to a dungeon room)
 * moves to the new room that covers the most of the old one. A room that is gone drops its link.
 */
export function carryAreaLinks(old: FogArea[], fresh: FogArea[]): FogArea[] {
  const out = fresh.map((a) => ({ ...a }));
  for (const o of old) {
    if (!o.entityId || o.points.length < 3) continue;
    const xs = o.points.map((p) => p.x);
    const ys = o.points.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const samples: Pt[] = [];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
      const p: Pt = { x: x0 + ((i + 0.5) / 9) * (x1 - x0), y: y0 + ((j + 0.5) / 9) * (y1 - y0) };
      if (pointInPolygon(p, o.points)) samples.push(p);
    }
    let best: FogArea | undefined;
    let bestHits = 0;
    for (const n of out) {
      if (n.entityId) continue;
      const hits = samples.filter((p) => pointInPolygon(p, n.points)).length;
      if (hits > bestHits || (hits === bestHits && hits > 0 && n.id === o.id)) [best, bestHits] = [n, hits];
    }
    if (best) best.entityId = o.entityId;
  }
  return out;
}

/**
 * Rooms and drawn fog re-fitted to a new grid (#540: switching to hexes left old boxes square).
 * Brush strokes keep their shape; rooms the map maker owns ("b-") follow the maker instead.
 */
export function refitToGrid(state: MapState, g: Grid): MapState {
  if (g.type === "none") return state;
  return {
    ...state,
    fog: {
      ...state.fog,
      ops: state.fog.ops.map((o) => {
        if (o.kind !== "poly" || o.id.startsWith("b-")) return o;
        const points = snapArea(g, o.points, o.op);
        return points ? { ...o, points } : o;
      }),
    },
    areas: state.areas.map((a) => {
      if (a.id.startsWith("b-")) return a;
      // A room is revealed as a whole later, so its edge plays safe the same way as a reveal.
      const points = snapArea(g, a.points, "reveal");
      return points ? { ...a, points } : a;
    }),
  };
}

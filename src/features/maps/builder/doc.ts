// "Build here" map maker (Stage 8, from carterterickson/dnd-map-builder's plan). Pure, unit-tested.
// A built map is a grid of painted cells (hexes by default, squares when Dwarven Forge pieces fit),
// walls that draw themselves around floors, doors, props, true-size Dwarven Forge outlines, and a
// DM layer (secret areas, secret doors, traps, notes) that never reaches the players' picture.

import { hexCenter, type Grid, type Pt } from "../geometry";

export type CellShape = "hex" | "square";
export type GridLines = "faint" | "etched" | "corners";

/** Floor codes, one character per cell. "." = no floor (solid rock indoors, open ground outdoors). */
export const FLOORS = {
  f: { label: "Flagstone", color: "#8d8779" },
  c: { label: "Cobblestone", color: "#7e786c" },
  b: { label: "Brick", color: "#8a5a45" },
  p: { label: "Wood planks", color: "#8b6a46" },
  r: { label: "Cave floor", color: "#6f665a" },
  d: { label: "Dirt", color: "#8a7556" },
  g: { label: "Grass", color: "#5f7a3e" },
  s: { label: "Sand", color: "#c2ab7c" },
  w: { label: "Water", color: "#3f6f86" },
} as const;
export type FloorCode = keyof typeof FLOORS;
export const isFloor = (ch: string): ch is FloorCode => Object.hasOwn(FLOORS, ch);

/** What fills cells with no floor. */
export const GROUNDS = {
  rock: { label: "Solid rock", color: "#2c2a27" },
  grass: { label: "Grass", color: "#5f7a3e" },
  dirt: { label: "Dirt", color: "#8a7556" },
  water: { label: "Water", color: "#2f5a70" },
  sand: { label: "Sand", color: "#c2ab7c" },
} as const;
export type Ground = keyof typeof GROUNDS;

export type WallStyle = "stone" | "rough" | "wood" | "none";

/** An edge override: a door or secret door in a wall, an extra wall between two floors, or a gap. */
export type EdgeKind = "wall" | "door" | "secret" | "open";

export type Prop = { id: string; kind: string; x: number; y: number; rot: number; s?: number; dm?: boolean };
/** A Dwarven Forge piece outline, true size. x, y = center (cell units), rot in degrees (0 or 90). */
export type DfPiece = { id: string; piece: string; x: number; y: number; rot: number };
/** DM-only marks: traps and notes. */
export type Mark = { id: string; kind: "trap" | "note"; x: number; y: number; text: string };

export type BuildDoc = {
  v: 1;
  name: string;
  template: string;
  seed: number;
  shape: CellShape;
  lines: GridLines;
  cols: number;
  rows: number;
  ground: Ground;
  walls: WallStyle;
  /** cols × rows floor codes, row by row. */
  floor: string;
  /** cols × rows, "1" = secret area (DM layer; starts hidden under fog). */
  secret: string;
  /** Edge overrides, keyed by canonical edge key (see edgeKey). */
  edges: Record<string, EdgeKind>;
  props: Prop[];
  df: DfPiece[];
  marks: Mark[];
};

export const MAX_CELLS = 60;

export function blankDoc(over: Partial<BuildDoc> = {}): BuildDoc {
  const cols = clampInt(over.cols ?? 16, 4, MAX_CELLS);
  const rows = clampInt(over.rows ?? 12, 4, MAX_CELLS);
  return {
    v: 1,
    name: "New map",
    template: "blank",
    seed: 1,
    shape: "hex",
    lines: "etched",
    ground: "rock",
    walls: "stone",
    edges: {},
    props: [],
    df: [],
    marks: [],
    ...over,
    cols,
    rows,
    floor: fit(over.floor, cols * rows, "."),
    secret: fit(over.secret, cols * rows, "0"),
  };
}

const clampInt = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(n) ? n : lo)));
const fit = (s: string | undefined, n: number, pad: string) => (s ?? "").slice(0, n).padEnd(n, pad);

/** Reads a stored doc, fixing anything missing or out of range. */
export function readDoc(raw: unknown): BuildDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<BuildDoc>;
  if (d.v !== 1 || typeof d.floor !== "string") return null;
  const arr = <T,>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => x && typeof x === "object" && ok(x)) : []);
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  return blankDoc({
    name: typeof d.name === "string" ? d.name.slice(0, 200) : "Map",
    template: typeof d.template === "string" ? d.template : "blank",
    seed: num(d.seed) ? d.seed : 1,
    shape: d.shape === "square" ? "square" : "hex",
    lines: d.lines === "etched" || d.lines === "corners" ? d.lines : "faint",
    ground: d.ground && Object.hasOwn(GROUNDS, d.ground) ? d.ground : "rock",
    walls: d.walls === "rough" || d.walls === "wood" || d.walls === "none" ? d.walls : "stone",
    cols: num(d.cols) ? d.cols : 16,
    rows: num(d.rows) ? d.rows : 12,
    floor: d.floor.replace(/[^.fcbprdgsw]/g, "."),
    secret: typeof d.secret === "string" ? d.secret.replace(/[^01]/g, "0") : "",
    edges: d.edges && typeof d.edges === "object" ? Object.fromEntries(Object.entries(d.edges).filter(([, v]) => v === "wall" || v === "door" || v === "secret" || v === "open")) : {},
    props: arr<Prop>(d.props, (p) => typeof p.id === "string" && typeof p.kind === "string" && num(p.x) && num(p.y)),
    df: arr<DfPiece>(d.df, (p) => typeof p.id === "string" && typeof p.piece === "string" && num(p.x) && num(p.y)),
    marks: arr<Mark>(d.marks, (m) => typeof m.id === "string" && (m.kind === "trap" || m.kind === "note") && num(m.x) && num(m.y)),
  });
}

// --- Cells ------------------------------------------------------------------

export const idx = (doc: Pick<BuildDoc, "cols">, c: number, r: number) => r * doc.cols + c;
export const inside = (doc: Pick<BuildDoc, "cols" | "rows">, c: number, r: number) => c >= 0 && r >= 0 && c < doc.cols && r < doc.rows;
export const floorAt = (doc: BuildDoc, c: number, r: number) => (inside(doc, c, r) ? doc.floor[idx(doc, c, r)] : ".");

/** Square: E, S, W, N. Hex (pointy-top, odd rows shifted right): E, SE, SW, W, NW, NE. */
export function dirCount(shape: CellShape) {
  return shape === "hex" ? 6 : 4;
}

export function neighbor(shape: CellShape, c: number, r: number, dir: number): [number, number] {
  if (shape === "square") return [[c + 1, r], [c, r + 1], [c - 1, r], [c, r - 1]][dir] as [number, number];
  const odd = r & 1;
  const d = odd
    ? [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]]
    : [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];
  return [c + d[dir][0], r + d[dir][1]];
}

const opposite = (shape: CellShape, dir: number) => (dir + dirCount(shape) / 2) % dirCount(shape);

/** One key per shared edge, whichever side it is named from. */
export function edgeKey(shape: CellShape, c: number, r: number, dir: number): string {
  const half = dirCount(shape) / 2;
  if (dir < half) return `${c},${r},${dir}`;
  const [nc, nr] = neighbor(shape, c, r, dir);
  return `${nc},${nr},${opposite(shape, dir)}`;
}

/** Grid for the saved battle map, matching the existing map tools (hex size = flat-to-flat width). */
export function gridFor(doc: Pick<BuildDoc, "shape" | "lines">, px: number): Grid & { lines: GridLines } {
  return { type: doc.shape, size: px, offsetX: 0, offsetY: 0, feet: 5, scale: "room", lines: doc.lines };
}

const SQRT3 = Math.sqrt(3);

export function imageSize(doc: Pick<BuildDoc, "shape" | "cols" | "rows">, px: number): { width: number; height: number } {
  if (doc.shape === "square") return { width: doc.cols * px, height: doc.rows * px };
  const R = px / SQRT3;
  return { width: Math.ceil(px * (doc.cols + 0.5)), height: Math.ceil(2 * R + 1.5 * R * (doc.rows - 1)) };
}

/** Center of a cell in image pixels. */
export function cellCenterPx(doc: Pick<BuildDoc, "shape">, px: number, c: number, r: number): Pt {
  if (doc.shape === "square") return { x: (c + 0.5) * px, y: (r + 0.5) * px };
  return hexCenter({ type: "hex", size: px, offsetX: 0, offsetY: 0, feet: 5 }, c - Math.floor(r / 2), r);
}

/** Corners of a cell, clockwise from the top-right (hex) or top-left (square). */
export function cellCorners(doc: Pick<BuildDoc, "shape">, px: number, c: number, r: number): Pt[] {
  const m = cellCenterPx(doc, px, c, r);
  if (doc.shape === "square") {
    const h = px / 2;
    // Corner i starts edge i: E edge runs top-right → bottom-right, S bottom-right → bottom-left, ...
    return [{ x: m.x + h, y: m.y - h }, { x: m.x + h, y: m.y + h }, { x: m.x - h, y: m.y + h }, { x: m.x - h, y: m.y - h }];
  }
  const R = px / SQRT3;
  // Edge i (E, SE, SW, W, NW, NE) runs from corner at 60i-30° to 60i+30°.
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return { x: m.x + R * Math.cos(a), y: m.y + R * Math.sin(a) };
  });
}

export function edgeEnds(doc: Pick<BuildDoc, "shape">, px: number, c: number, r: number, dir: number): [Pt, Pt] {
  const k = cellCorners(doc, px, c, r);
  return [k[dir], k[(dir + 1) % k.length]];
}

/** The cell under an image point. */
export function cellAtPx(doc: Pick<BuildDoc, "shape" | "cols" | "rows">, px: number, p: Pt): [number, number] {
  if (doc.shape === "square") return [Math.floor(p.x / px), Math.floor(p.y / px)];
  // Nearest center among a few candidate rows is exact for hexes.
  const R = px / SQRT3;
  const r0 = Math.floor((p.y - R) / (1.5 * R));
  let best: [number, number] = [0, 0];
  let bd = Infinity;
  for (let r = r0 - 1; r <= r0 + 2; r++) {
    const shift = r & 1 ? px / 2 : 0;
    const c0 = Math.floor((p.x - shift) / px);
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      const m = cellCenterPx(doc, px, c, r);
      const d = (m.x - p.x) ** 2 + (m.y - p.y) ** 2;
      if (d < bd) {
        bd = d;
        best = [c, r];
      }
    }
  }
  return best;
}

/** The cell edge nearest an image point (for doors and walls). */
export function edgeAtPx(doc: BuildDoc, px: number, p: Pt): { c: number; r: number; dir: number } {
  const [c, r] = cellAtPx(doc, px, p);
  const m = cellCenterPx(doc, px, c, r);
  const ang = Math.atan2(p.y - m.y, p.x - m.x);
  const n = dirCount(doc.shape);
  // Edge i faces 60i° (hex) or 0/90/180/270° (square, i = E, S, W, N).
  const step = (2 * Math.PI) / n;
  const dir = ((Math.round(ang / step) % n) + n) % n;
  return { c, r, dir };
}

// --- Walls -----------------------------------------------------------------

export type Edge = { c: number; r: number; dir: number; a: Pt; b: Pt; kind: "wall" | "door" | "secret" };

/**
 * Every edge that draws something: walls around floors (when the map has walls), extra walls
 * between floors, and doors. Outdoor maps (walls "none") only draw the edges set by hand.
 */
export function edgesOf(doc: BuildDoc, px: number): Edge[] {
  const out: Edge[] = [];
  const half = dirCount(doc.shape) / 2;
  const seen = new Set<string>();
  for (let r = -1; r <= doc.rows; r++)
    for (let c = -1; c <= doc.cols; c++)
      for (let dir = 0; dir < dirCount(doc.shape); dir++) {
        const here = isFloor(floorAt(doc, c, r));
        const [nc, nr] = neighbor(doc.shape, c, r, dir);
        if (!inside(doc, c, r) && !inside(doc, nc, nr)) continue;
        if (!here) continue; // name every edge from its floor side
        const key = edgeKey(doc.shape, c, r, dir);
        if (seen.has(key)) continue;
        seen.add(key);
        const there = isFloor(floorAt(doc, nc, nr));
        const set = doc.edges[key];
        const boundary = !there && doc.walls !== "none";
        let kind: Edge["kind"] | null = null;
        if (set === "open") kind = null;
        else if (set === "door" || set === "secret") kind = set;
        else if (set === "wall" || boundary) kind = "wall";
        if (!kind) continue;
        const [a, b] = edgeEnds(doc, px, c, r, dir);
        out.push({ c, r, dir, a, b, kind });
        void half;
      }
  return out;
}

// --- Editing -----------------------------------------------------------------

function setChars(s: string, cells: number[], ch: string): string {
  if (!cells.length) return s;
  const a = s.split("");
  for (const i of cells) a[i] = ch;
  return a.join("");
}

/** Cells inside a rectangle of cells (inclusive), clipped to the map. */
export function rectCells(doc: Pick<BuildDoc, "cols" | "rows">, c0: number, r0: number, c1: number, r1: number): number[] {
  const out: number[] = [];
  for (let r = Math.max(0, Math.min(r0, r1)); r <= Math.min(doc.rows - 1, Math.max(r0, r1)); r++)
    for (let c = Math.max(0, Math.min(c0, c1)); c <= Math.min(doc.cols - 1, Math.max(c0, c1)); c++) out.push(idx(doc, c, r));
  return out;
}

export function paint(doc: BuildDoc, cells: number[], code: FloorCode | "."): BuildDoc {
  const floor = setChars(doc.floor, cells, code);
  // Erasing a floor also clears its secret flag.
  const secret = code === "." ? setChars(doc.secret, cells, "0") : doc.secret;
  return floor === doc.floor && secret === doc.secret ? doc : { ...doc, floor, secret };
}

export function markSecret(doc: BuildDoc, cells: number[], on: boolean): BuildDoc {
  const keep = cells.filter((i) => isFloor(doc.floor[i]));
  const secret = setChars(doc.secret, keep, on ? "1" : "0");
  return secret === doc.secret ? doc : { ...doc, secret };
}

/** Cycles an edge: floor boundary wall → door → secret door → gap → wall; inside a room: none → wall → door → secret → none. */
export function cycleEdge(doc: BuildDoc, c: number, r: number, dir: number, to?: EdgeKind | null): BuildDoc {
  const key = edgeKey(doc.shape, c, r, dir);
  const [nc, nr] = neighbor(doc.shape, c, r, dir);
  const a = isFloor(floorAt(doc, c, r));
  const b = isFloor(floorAt(doc, nc, nr));
  if (!a && !b) return doc;
  const boundary = a !== b && doc.walls !== "none";
  const now = doc.edges[key] ?? (boundary ? "wall" : null);
  const order: (EdgeKind | null)[] = boundary ? ["wall", "door", "secret", "open"] : [null, "wall", "door", "secret"];
  const next = to !== undefined ? to : order[(order.indexOf(now) + 1) % order.length];
  const edges = { ...doc.edges };
  const plain = boundary ? next === "wall" : next === null;
  if (plain || next === null) delete edges[key];
  else edges[key] = next;
  return { ...doc, edges };
}

let n = 0;
export const newPartId = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;

export function resize(doc: BuildDoc, cols: number, rows: number): BuildDoc {
  const nc = clampInt(cols, 4, MAX_CELLS);
  const nr = clampInt(rows, 4, MAX_CELLS);
  let floor = "";
  let secret = "";
  for (let r = 0; r < nr; r++)
    for (let c = 0; c < nc; c++) {
      floor += inside(doc, c, r) ? doc.floor[idx(doc, c, r)] : ".";
      secret += inside(doc, c, r) ? doc.secret[idx(doc, c, r)] : "0";
    }
  const keep = (p: { x: number; y: number }) => p.x < nc + 1 && p.y < nr + 1;
  return { ...doc, cols: nc, rows: nr, floor, secret, props: doc.props.filter(keep), df: doc.df.filter(keep), marks: doc.marks.filter(keep) };
}

// --- Rooms (fog areas) ------------------------------------------------------

/**
 * Rooms for one-click reveal: floor cells joined without crossing a wall or door. A secret area
 * is always its own room. Each comes with its outline in image pixels.
 */
export function rooms(doc: BuildDoc, px: number): { cells: number[]; secret: boolean; outline: Pt[] }[] {
  const blocked = new Set(edgesOf(doc, px).map((e) => edgeKey(doc.shape, e.c, e.r, e.dir)));
  const seen = new Uint8Array(doc.cols * doc.rows);
  const out: { cells: number[]; secret: boolean; outline: Pt[] }[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || !isFloor(doc.floor[start])) continue;
    const secret = doc.secret[start] === "1";
    const cells: number[] = [];
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      cells.push(i);
      const c = i % doc.cols;
      const r = Math.floor(i / doc.cols);
      for (let dir = 0; dir < dirCount(doc.shape); dir++) {
        const [nc, nr] = neighbor(doc.shape, c, r, dir);
        if (!inside(doc, nc, nr)) continue;
        const j = idx(doc, nc, nr);
        if (seen[j] || !isFloor(doc.floor[j]) || (doc.secret[j] === "1") !== secret) continue;
        if (blocked.has(edgeKey(doc.shape, c, r, dir))) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
    for (const part of withoutHoles(doc, px, cells)) out.push({ cells: part, secret, outline: outline(doc, px, part) });
  }
  return out;
}

/**
 * A fog area is one filled outline, so a room that wraps around another area (say a secret
 * closet in its middle) would reveal that area too. Such a room is cut into pieces at the hole's
 * left edge until no piece encloses anything.
 */
function withoutHoles(doc: BuildDoc, px: number, cells: number[], depth = 0): number[][] {
  const loops = outlineLoops(doc, px, cells);
  if (loops.length < 2 || depth > 6) return [cells];
  const hole = loops[loops.length - 1];
  const left = hole.reduce((a, b) => (b.x < a.x ? b : a));
  const [cut] = cellAtPx(doc, px, { x: left.x + px * 0.4, y: left.y });
  const sides = [cells.filter((i) => i % doc.cols < cut), cells.filter((i) => i % doc.cols >= cut)];
  if (!sides[0].length || !sides[1].length) return [cells];
  return sides.flatMap((side) => pieces(doc, side)).flatMap((piece) => withoutHoles(doc, px, piece, depth + 1));
}

/** Splits cells into groups that touch (by shared sides). */
function pieces(doc: BuildDoc, cells: number[]): number[][] {
  const left = new Set(cells);
  const out: number[][] = [];
  for (const start of cells) {
    if (!left.has(start)) continue;
    left.delete(start);
    const group: number[] = [];
    const stack = [start];
    while (stack.length) {
      const i = stack.pop()!;
      group.push(i);
      const c = i % doc.cols;
      const r = Math.floor(i / doc.cols);
      for (let dir = 0; dir < dirCount(doc.shape); dir++) {
        const [nc, nr] = neighbor(doc.shape, c, r, dir);
        if (!inside(doc, nc, nr)) continue;
        const j = idx(doc, nc, nr);
        if (left.delete(j)) stack.push(j);
      }
    }
    out.push(group);
  }
  return out;
}

/** The outer outline of a set of cells: boundary edges chained into loops, longest loop kept. */
export function outline(doc: BuildDoc, px: number, cells: number[]): Pt[] {
  return outlineLoops(doc, px, cells)[0] ?? [];
}

/** Every boundary loop of a set of cells, longest first: the outer edge, then any holes. */
function outlineLoops(doc: BuildDoc, px: number, cells: number[]): Pt[][] {
  const set = new Set(cells);
  const k = (p: Pt) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
  const next = new Map<string, Pt[]>();
  for (const i of cells) {
    const c = i % doc.cols;
    const r = Math.floor(i / doc.cols);
    for (let dir = 0; dir < dirCount(doc.shape); dir++) {
      const [nc, nr] = neighbor(doc.shape, c, r, dir);
      if (inside(doc, nc, nr) && set.has(idx(doc, nc, nr))) continue;
      const [a, b] = edgeEnds(doc, px, c, r, dir);
      const list = next.get(k(a)) ?? [];
      list.push(a, b);
      next.set(k(a), list);
    }
  }
  const loops: Pt[][] = [];
  while (next.size) {
    const [firstKey, list] = next.entries().next().value as [string, Pt[]];
    const loop: Pt[] = [list[0]];
    let key = firstKey;
    for (let guard = 0; guard < 100000; guard++) {
      const l = next.get(key);
      if (!l || !l.length) {
        next.delete(key);
        break;
      }
      l.shift();
      const b = l.shift()!;
      if (!l.length) next.delete(key);
      key = k(b);
      if (key === k(loop[0])) break;
      loop.push(b);
    }
    loops.push(loop);
  }
  return loops.sort((a, b) => b.length - a.length);
}

// --- Dwarven Forge --------------------------------------------------------------

/**
 * Dwarven Forge pieces on a 1 inch grid. Measured: 2×2 floor = 49.3 mm, 8×8 = 199.9 mm
 * (dnd-map-builder decisions, Nov 30). Other sizes scale by the same ratio (UNVERIFIED).
 */
export const DF_PIECES: Record<string, { label: string; w: number; h: number }> = {
  "1x1": { label: "1×1 floor", w: 1, h: 1 },
  "2x2": { label: "2×2 floor", w: 49.3 / 25.4, h: 49.3 / 25.4 },
  "2x4": { label: "2×4 floor", w: (49.3 / 25.4), h: (49.3 / 25.4) * 2 },
  "4x4": { label: "4×4 floor", w: (49.3 / 25.4) * 2, h: (49.3 / 25.4) * 2 },
  "8x8": { label: "8×8 floor", w: 199.9 / 25.4, h: 199.9 / 25.4 },
};

/** Squares line up with Dwarven Forge's 1 inch grid. Suggest them when a hex map has 2+ pieces. */
export function suggestSquares(doc: Pick<BuildDoc, "shape" | "df">): boolean {
  return doc.shape === "hex" && doc.df.length >= 2;
}

/**
 * The same design on the other grid. Painted cells keep their cells; props, Dwarven Forge pieces
 * and DM marks move with the cell they sat in (keeping their offset inside it), since hex rows sit
 * closer together than square rows. Edge overrides don't carry across and are dropped.
 */
export function reshape(doc: BuildDoc, shape: BuildDoc["shape"]): BuildDoc {
  if (shape === doc.shape) return doc;
  const next = { ...doc, shape };
  const move = <T extends { x: number; y: number }>(o: T): T => {
    const [c, r] = cellAtPx(doc, 1, o);
    const from = cellCenterPx(doc, 1, c, r);
    const to = cellCenterPx(next, 1, c, r);
    return { ...o, x: to.x + (o.x - from.x), y: to.y + (o.y - from.y) };
  };
  return { ...next, edges: carryEdges(doc, shape), props: doc.props.map(move), df: doc.df.map(move), marks: doc.marks.map(move) };
}

/**
 * Doors, secret doors and extra walls follow a change of cell shape, so rooms stay split where
 * they were. Hex neighbours that aren't neighbours on squares (the slanted ones) get the edge
 * straight above or below instead.
 */
function carryEdges(doc: BuildDoc, shape: CellShape): BuildDoc["edges"] {
  const out: BuildDoc["edges"] = {};
  for (const [key, kind] of Object.entries(doc.edges)) {
    const [c, r, dir] = key.split(",").map(Number);
    const [nc, nr] = neighbor(doc.shape, c, r, dir);
    let found: string | null = null;
    for (const [a, b] of [
      [[c, r], [nc, nr]],
      [[nc, nr], [c, r]],
    ] as const) {
      for (let d = 0; d < dirCount(shape) && !found; d++) {
        const [x, y] = neighbor(shape, a[0], a[1], d);
        if (x === b[0] && y === b[1]) found = edgeKey(shape, a[0], a[1], d);
      }
      if (found) break;
    }
    if (!found && shape === "square") found = edgeKey(shape, c, r, nr > r ? 1 : nr < r ? 3 : nc > c ? 0 : 2);
    if (found) out[found] = kind;
  }
  return out;
}

/**
 * Moves a picture position from one grid to another (cell size and/or hexes ↔ squares): the point
 * keeps its cell and its offset inside it, scaled to the new cell size.
 */
export function relayout(from: { px: number; shape: BuildDoc["shape"] }, to: { px: number; shape: BuildDoc["shape"] }): (p: Pt) => Pt {
  const k = to.px / from.px;
  if (from.shape === to.shape) return (p) => ({ x: p.x * k, y: p.y * k });
  const any = { cols: 0, rows: 0 };
  return (p) => {
    const [c, r] = cellAtPx({ ...any, shape: from.shape }, from.px, p);
    const a = cellCenterPx({ shape: from.shape }, from.px, c, r);
    const b = cellCenterPx({ shape: to.shape }, to.px, c, r);
    return { x: b.x + (p.x - a.x) * k, y: b.y + (p.y - a.y) * k };
  };
}

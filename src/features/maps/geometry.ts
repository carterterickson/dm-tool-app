// Battle map math (F-08.03, F-08.04). Pure, unit-tested. Coordinates are image pixels.

export type Pt = { x: number; y: number };

export type Grid = {
  type: "square" | "hex" | "none";
  /** Cell size in image pixels. */
  size: number;
  offsetX: number;
  offsetY: number;
  /** Feet per cell (5 in D&D). */
  feet: number;
  /** World maps: miles per 100 image pixels. */
  milesPer100px?: number;
  /** How big an area the map shows (world, region, settlement, building, room). Sorts the gallery. */
  scale?: string;
  /** Grid line look: faint (default), etched into the floor, or corners only. */
  lines?: "faint" | "etched" | "corners";
};

export const defaultGrid = (): Grid => ({ type: "square", size: 70, offsetX: 0, offsetY: 0, feet: 5 });

/** Reads a stored grid, fixing anything missing or out of range. */
export function readGrid(raw: unknown): Grid {
  const g = (raw && typeof raw === "object" ? raw : {}) as Partial<Grid>;
  const d = defaultGrid();
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  return {
    type: g.type === "hex" || g.type === "none" ? g.type : "square",
    size: num(g.size, d.size, 8, 1000),
    offsetX: num(g.offsetX, 0, -1000, 1000),
    offsetY: num(g.offsetY, 0, -1000, 1000),
    feet: num(g.feet, 5, 1, 5280),
    ...(typeof g.milesPer100px === "number" && g.milesPer100px > 0 ? { milesPer100px: Math.min(100000, g.milesPer100px) } : {}),
    ...(typeof g.scale === "string" && g.scale ? { scale: g.scale } : {}),
    ...(g.lines === "etched" || g.lines === "corners" ? { lines: g.lines } : {}),
  };
}

// Hex grids are pointy-top; `size` is the flat-to-flat width. Axial coordinates (q, r).
const SQRT3 = Math.sqrt(3);
const hexR = (g: Grid) => g.size / SQRT3;

export function hexCenter(g: Grid, q: number, r: number): Pt {
  const R = hexR(g);
  return { x: g.offsetX + g.size / 2 + g.size * (q + r / 2), y: g.offsetY + R + 1.5 * R * r };
}

/** Axial hex under a point (cube rounding). */
export function hexAt(g: Grid, p: Pt): { q: number; r: number } {
  const R = hexR(g);
  const rf = (p.y - g.offsetY - R) / (1.5 * R);
  const qf = (p.x - g.offsetX - g.size / 2) / g.size - rf / 2;
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q: q + 0, r: r + 0 };
}

export function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** SVG path of every hex outline covering a width × height image. */
export function hexGridPath(g: Grid, width: number, height: number): string {
  const R = hexR(g);
  const parts: string[] = [];
  const rows = Math.ceil(height / (1.5 * R)) + 2;
  for (let r = -1; r < rows; r++) {
    const shift = Math.floor(r / 2);
    for (let q = -1 - shift; q < Math.ceil(width / g.size) + 1 - shift; q++) {
      const c = hexCenter(g, q, r);
      if (c.x < -g.size || c.y < -2 * R || c.x > width + g.size || c.y > height + 2 * R) continue;
      const pts = [0, 1, 2, 3, 4, 5].map((i) => {
        const a = (Math.PI / 180) * (60 * i - 30);
        return `${(c.x + R * Math.cos(a)).toFixed(1)},${(c.y + R * Math.sin(a)).toFixed(1)}`;
      });
      parts.push(`M${pts.join("L")}Z`);
    }
  }
  return parts.join("");
}

/** Column and row of the square cell under a point. */
export function cellAt(g: Grid, p: Pt): { col: number; row: number } {
  return { col: Math.floor((p.x - g.offsetX) / g.size), row: Math.floor((p.y - g.offsetY) / g.size) };
}

/** Center of a square cell. */
export function cellCenter(g: Grid, col: number, row: number): Pt {
  return { x: g.offsetX + (col + 0.5) * g.size, y: g.offsetY + (row + 0.5) * g.size };
}

/**
 * Snaps a token's top-left corner so it fills whole cells. A token `cells` wide
 * (Medium 1, Large 2, Huge 3, Gargantuan 4) is snapped by its center.
 */
export function snapToken(g: Grid, center: Pt, cells: number): Pt {
  if (g.type === "none") return center;
  if (g.type === "hex") {
    const h = hexAt(g, center);
    return hexCenter(g, h.q, h.r);
  }
  const span = Math.max(1, cells);
  const half = (span * g.size) / 2;
  const col = Math.round((center.x - half - g.offsetX) / g.size);
  const row = Math.round((center.y - half - g.offsetY) / g.size);
  return { x: g.offsetX + col * g.size + half, y: g.offsetY + row * g.size + half };
}

/**
 * Distance in feet between two points using the 2024 rules: every square, diagonal or not,
 * costs one cell. Hex grids count hexes. No grid: straight line.
 */
export function distanceFeet(g: Grid, a: Pt, b: Pt): number {
  if (g.type === "none") return Math.round((Math.hypot(b.x - a.x, b.y - a.y) / g.size) * g.feet);
  if (g.type === "hex") return hexDistance(hexAt(g, a), hexAt(g, b)) * g.feet;
  const ca = cellAt(g, a);
  const cb = cellAt(g, b);
  return Math.max(Math.abs(ca.col - cb.col), Math.abs(ca.row - cb.row)) * g.feet;
}

/** Cell size from two clicks the DM made across `cells` grid squares (grid alignment). */
export function fitGrid(g: Grid, a: Pt, b: Pt, cells: number): Grid {
  const n = Math.max(1, Math.round(cells));
  const size = Math.max(8, Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / n);
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  return { ...g, size, offsetX: mod(left, size), offsetY: mod(top, size) };
}

const mod = (v: number, m: number) => ((v % m) + m) % m;

/** Token width in cells by creature size. */
export const SIZE_CELLS: Record<string, number> = { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };

export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Normalizes a drag into a rectangle as four corners. */
export function rectPoints(a: Pt, b: Pt): Pt[] {
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

export type Template = "sphere" | "cube" | "cone" | "line";

/**
 * Whether a point falls inside a spell area. `origin` is the caster/center, `to` sets
 * direction and the size in feet comes from `feet`. Cone: width equals length (2024 rules).
 * Line: 5 ft wide.
 */
export function inTemplate(g: Grid, t: Template, origin: Pt, to: Pt, feet: number, p: Pt): boolean {
  const px = (feet / g.feet) * g.size;
  const dx = to.x - origin.x;
  const dy = to.y - origin.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const rx = p.x - origin.x;
  const ry = p.y - origin.y;
  const along = rx * ux + ry * uy;
  const across = Math.abs(-rx * uy + ry * ux);
  switch (t) {
    case "sphere":
      return Math.hypot(rx, ry) <= px;
    case "cube":
      return along >= 0 && along <= px && across <= px / 2;
    case "line":
      return along >= 0 && along <= px && across <= (5 / g.feet) * g.size / 2;
    case "cone":
      return along >= 0 && along <= px && across <= along / 2;
  }
}

/** Outline of a template for drawing. */
export function templateShape(g: Grid, t: Template, origin: Pt, to: Pt, feet: number): { circle?: { c: Pt; r: number }; poly?: Pt[] } {
  const px = (feet / g.feet) * g.size;
  if (t === "sphere") return { circle: { c: origin, r: px } };
  const dx = to.x - origin.x;
  const dy = to.y - origin.y;
  const len = Math.hypot(dx, dy) || 1;
  const u = { x: dx / len, y: dy / len };
  const n = { x: -u.y, y: u.x };
  const w = t === "cone" ? px / 2 : t === "line" ? ((5 / g.feet) * g.size) / 2 : px / 2;
  const far = { x: origin.x + u.x * px, y: origin.y + u.y * px };
  if (t === "cone")
    return { poly: [origin, { x: far.x + n.x * w, y: far.y + n.y * w }, { x: far.x - n.x * w, y: far.y - n.y * w }] };
  return {
    poly: [
      { x: origin.x + n.x * w, y: origin.y + n.y * w },
      { x: far.x + n.x * w, y: far.y + n.y * w },
      { x: far.x - n.x * w, y: far.y - n.y * w },
      { x: origin.x - n.x * w, y: origin.y - n.y * w },
    ],
  };
}

/**
 * The reveal box snapped to the grid, as a polygon. Squares: every square from the one where the
 * drag started to the one under the pointer. Hexes: the block of hexes between those two, rows
 * from the start row to the end row and columns likewise (odd rows sit half a hex right), traced
 * as one outline. No grid: the box as dragged.
 */
export function snapBox(g: Grid, a: Pt, b: Pt): Pt[] {
  if (g.type === "none") return rectPoints(a, b);
  if (g.type === "square") {
    const ca = cellAt(g, a);
    const cb = cellAt(g, b);
    const c0 = Math.min(ca.col, cb.col);
    const r0 = Math.min(ca.row, cb.row);
    const c1 = Math.max(ca.col, cb.col) + 1;
    const r1 = Math.max(ca.row, cb.row) + 1;
    return rectPoints({ x: g.offsetX + c0 * g.size, y: g.offsetY + r0 * g.size }, { x: g.offsetX + c1 * g.size, y: g.offsetY + r1 * g.size });
  }
  const ha = hexAt(g, a);
  const hb = hexAt(g, b);
  // Offset columns: q + floor(r / 2) keeps a column straight down the page.
  const col = (h: { q: number; r: number }) => h.q + Math.floor(h.r / 2);
  const r0 = Math.min(ha.r, hb.r);
  const r1 = Math.max(ha.r, hb.r);
  const c0 = Math.min(col(ha), col(hb));
  const c1 = Math.max(col(ha), col(hb));
  const cells: { q: number; r: number }[] = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells.push({ q: c - Math.floor(r / 2), r });
  return hexOutline(g, cells);
}

/** Corners of a pointy-top hex, clockwise on screen from the upper right. */
export function hexCorners(g: Grid, q: number, r: number): Pt[] {
  const c = hexCenter(g, q, r);
  const R = hexR(g);
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const t = (Math.PI / 180) * (60 * i - 30);
    return { x: c.x + R * Math.cos(t), y: c.y + R * Math.sin(t) };
  });
}

/** Outer outline of a joined set of hexes (edges only one hex owns, chained into a loop). */
export function hexOutline(g: Grid, cells: { q: number; r: number }[]): Pt[] {
  // Corners are named on an integer lattice (half a hex across, a quarter of a hex down) so a
  // corner two hexes share gets one name however the pixel maths rounds on a fitted grid.
  const CORNER = [[1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1], [0, -2]];
  const edges: [string, string, Pt, Pt][] = [];
  const count = new Map<string, number>();
  for (const h of cells) {
    const k = hexCorners(g, h.q, h.r);
    const cx = 1 + 2 * h.q + h.r;
    const cy = 2 + 3 * h.r;
    const name = (i: number) => `${cx + CORNER[i][0]},${cy + CORNER[i][1]}`;
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      edges.push([name(i), name(j), k[i], k[j]]);
      const u = [name(i), name(j)].sort().join("|");
      count.set(u, (count.get(u) ?? 0) + 1);
    }
  }
  const next = new Map<string, string>();
  const at = new Map<string, Pt>();
  for (const [a, b, p] of edges) {
    if (count.get([a, b].sort().join("|")) !== 1) continue;
    next.set(a, b);
    at.set(a, p);
  }
  const first = next.keys().next().value;
  if (first === undefined) return [];
  const out: Pt[] = [at.get(first)!];
  let cur = next.get(first);
  while (cur !== undefined && cur !== first && out.length <= next.size) {
    out.push(at.get(cur)!);
    cur = next.get(cur);
  }
  return out;
}

/** Outer outline of a joined set of square cells (edges only one cell owns, chained into a loop). */
export function squareOutline(g: Grid, cells: { col: number; row: number }[]): Pt[] {
  const count = new Map<string, number>();
  const edges: [string, string][] = [];
  const key = (c: number, r: number) => `${c},${r}`;
  for (const { col, row } of cells) {
    const k = [key(col, row), key(col + 1, row), key(col + 1, row + 1), key(col, row + 1)];
    for (let i = 0; i < 4; i++) {
      const a = k[i];
      const b = k[(i + 1) % 4];
      edges.push([a, b]);
      const u = [a, b].sort().join("|");
      count.set(u, (count.get(u) ?? 0) + 1);
    }
  }
  const next = new Map<string, string>();
  for (const [a, b] of edges) if (count.get([a, b].sort().join("|")) === 1) next.set(a, b);
  const first = next.keys().next().value;
  if (first === undefined) return [];
  const at = (k: string) => {
    const [c, r] = k.split(",").map(Number);
    return { x: g.offsetX + c * g.size, y: g.offsetY + r * g.size };
  };
  const out: Pt[] = [at(first)];
  let cur = next.get(first);
  while (cur !== undefined && cur !== first && out.length <= next.size) {
    out.push(at(cur));
    cur = next.get(cur);
  }
  // Drop corners in the middle of a straight run.
  return out.filter((p, i) => {
    const a = out[(i - 1 + out.length) % out.length];
    const b = out[(i + 1) % out.length];
    return !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
  });
}

/**
 * A drawn area re-fitted to the grid (#540, after switching squares and hexes): the cells whose
 * centre lies inside it. A cell the outline cuts exactly through the middle plays safe and stays
 * hidden: it is left out of a reveal and kept in a hide. Null with no grid or no cell inside.
 */
export function snapArea(g: Grid, poly: Pt[], op: "reveal" | "hide"): Pt[] | null {
  if (g.type === "none" || poly.length < 3) return null;
  const eps = g.size * 0.02;
  const edge = (p: Pt) => Math.min(...poly.map((a, i) => distToSegment(p, a, poly[(i + 1) % poly.length])));
  const takes = (p: Pt) => (edge(p) <= eps ? op === "hide" : pointInPolygon(p, poly));
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const lo = { x: Math.min(...xs) - g.size, y: Math.min(...ys) - g.size };
  const hi = { x: Math.max(...xs) + g.size, y: Math.max(...ys) + g.size };
  if (g.type === "square") {
    const a = cellAt(g, lo);
    const b = cellAt(g, hi);
    const cells: { col: number; row: number }[] = [];
    const scanned: { p: Pt; in: boolean }[] = [];
    for (let row = a.row; row <= b.row; row++)
      for (let col = a.col; col <= b.col; col++) {
        const p = cellCenter(g, col, row);
        const t = takes(p);
        scanned.push({ p, in: t });
        if (t) cells.push({ col, row });
      }
    return cells.length ? oneOutline(squareOutline(g, cells), scanned) : null;
  }
  const R = g.size / Math.sqrt(3);
  const r0 = Math.floor((lo.y - g.offsetY) / (1.5 * R)) - 1;
  const r1 = Math.ceil((hi.y - g.offsetY) / (1.5 * R)) + 1;
  const cells: { q: number; r: number }[] = [];
  const scanned: { p: Pt; in: boolean }[] = [];
  for (let r = r0; r <= r1; r++) {
    const shift = Math.floor(r / 2);
    for (let c = Math.floor((lo.x - g.offsetX) / g.size) - 1; c <= Math.ceil((hi.x - g.offsetX) / g.size) + 1; c++) {
      const q = c - shift;
      const p = hexCenter(g, q, r);
      const t = takes(p);
      scanned.push({ p, in: t });
      if (t) cells.push({ q, r });
    }
  }
  return cells.length ? oneOutline(hexOutline(g, cells), scanned) : null;
}

/**
 * The outline only when it holds exactly the chosen cells. Cells that split into separate pieces
 * or leave a hole can't be one outline; null keeps the drawn shape as it was (Codex on #572).
 */
function oneOutline(outline: Pt[], scanned: { p: Pt; in: boolean }[]): Pt[] | null {
  if (outline.length < 3) return null;
  return scanned.every((s) => pointInPolygon(s.p, outline) === s.in) ? outline : null;
}

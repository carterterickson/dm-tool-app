// Draws a built map. The players' picture leaves out the DM layer; the DM view adds secret areas,
// secret doors, traps and notes on top. Pure drawing on any 2D canvas context.

import { strokeGrid } from "../grid-lines";
import { cellCorners, DF_PIECES, edgesOf, FLOORS, gridFor, GROUNDS, idx, imageSize, isFloor, type BuildDoc } from "./doc";
import { drawProp } from "./props";
import { hash } from "./rng";
import { drawTexture, shade } from "./textures";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type RenderOpts = {
  /** Pixels per cell. */
  px: number;
  /** Draw the DM layer (secret areas, secret doors, traps, notes, DM-only props). */
  dm?: boolean;
  /** Bake grid lines into the picture. Saved maps leave them to the map tools instead. */
  grid?: boolean;
};

const WALL = { stone: "#57524b", rough: "#4a443c", wood: "#5c4027", none: "#57524b" } as const;
export const AMBER = "#f2b13c";

function cellPath(doc: BuildDoc, px: number, cells: number[], grow = 0): Path2D {
  const p = new Path2D();
  for (const i of cells) {
    const k = cellCorners(doc, px, i % doc.cols, Math.floor(i / doc.cols));
    if (grow) {
      const cx = k.reduce((s, q) => s + q.x, 0) / k.length;
      const cy = k.reduce((s, q) => s + q.y, 0) / k.length;
      k.forEach((q) => {
        q.x += (q.x - cx) * grow;
        q.y += (q.y - cy) * grow;
      });
    }
    k.forEach((q, j) => (j ? p.lineTo(q.x, q.y) : p.moveTo(q.x, q.y)));
    p.closePath();
  }
  return p;
}

// Textures are slow to draw (thousands of slabs and specks), and drawing them under a clip of
// hundreds of cells is very slow in some browsers (Safari locked up on the Crypt template).
// So each texture is drawn once onto its own canvas, kept for the next redraw, and then placed
// with a single drawImage. Big one-off renders (the saved picture) skip the cache.
const CACHE_MAX_PX = 4_000_000;
const texCache = new Map<string, OffscreenCanvas>();
function texture(code: string, width: number, height: number, px: number, color: string, seed: number): OffscreenCanvas | null {
  if (typeof OffscreenCanvas === "undefined") return null;
  const key = `${code}|${color}|${seed}|${px}|${width}x${height}`;
  const hit = texCache.get(key);
  if (hit) {
    texCache.delete(key);
    texCache.set(key, hit);
    return hit;
  }
  const c = new OffscreenCanvas(width, height);
  drawTexture(c.getContext("2d")!, code, { x: 0, y: 0, w: width, h: height }, px, color, seed);
  if (width * height <= CACHE_MAX_PX) {
    texCache.set(key, c);
    while (texCache.size > 12) texCache.delete(texCache.keys().next().value!);
  }
  return c;
}

/** Lays a texture over the whole picture: from the cache when it can, else drawn in place. */
function lay(ctx: Ctx, code: string, width: number, height: number, px: number, color: string, seed: number) {
  const t = texture(code, width, height, px, color, seed);
  if (t) ctx.drawImage(t, 0, 0);
  else drawTexture(ctx, code, { x: 0, y: 0, w: width, h: height }, px, color, seed);
}

export function renderBuild(ctx: Ctx, doc: BuildDoc, o: RenderOpts) {
  const { px } = o;
  const { width, height } = imageSize(doc, px);

  // 1. Ground everywhere.
  lay(ctx, doc.ground, width, height, px, GROUNDS[doc.ground].color, doc.seed);

  // 2. Floors, one texture per kind laid over the whole map and clipped to its cells. Outdoor maps
  // grow each cell a little so painted paths blend into the ground instead of showing hex edges.
  const outdoor = doc.walls === "none";
  const byCode = new Map<string, number[]>();
  for (let i = 0; i < doc.floor.length; i++) if (isFloor(doc.floor[i])) byCode.set(doc.floor[i], [...(byCode.get(doc.floor[i]) ?? []), i]);
  const order = ["w", "g", "s", "d", "r", "c", "b", "f", "p"];
  for (const code of order) {
    const cells = byCode.get(code);
    if (!cells) continue;
    const color = FLOORS[code as keyof typeof FLOORS].color;
    if (outdoor && typeof OffscreenCanvas !== "undefined") {
      // Outdoors, paths and patches fade into the ground instead of showing cell edges.
      const layer = new OffscreenCanvas(width, height);
      const l = layer.getContext("2d")!;
      lay(l, code, width, height, px, color, doc.seed);
      l.globalCompositeOperation = "destination-in";
      l.filter = `blur(${(px * 0.18).toFixed(1)}px)`;
      l.fillStyle = "#000";
      l.fill(cellPath(doc, px, cells, 0.1));
      ctx.drawImage(layer, 0, 0);
      continue;
    }
    ctx.save();
    ctx.clip(cellPath(doc, px, cells, 0.002));
    lay(ctx, code, width, height, px, color, doc.seed);
    ctx.restore();
  }

  // Grid lines sit on the floor, under walls and props.
  if (o.grid) strokeGrid(ctx, gridFor(doc, px), width, height, doc.lines);

  // 3. Shadow just inside walls so floors read as sunk below them.
  const edges = edgesOf(doc, px);
  // A secret door looks like plain wall to players; the DM layer marks it.
  const walls = edges.filter((e) => e.kind === "wall" || e.kind === "secret");
  if (doc.walls !== "none" || walls.length) {
    const style = doc.walls === "none" ? "stone" : doc.walls;
    const wallPath = new Path2D();
    for (const e of walls) {
      wallPath.moveTo(e.a.x, e.a.y);
      wallPath.lineTo(e.b.x, e.b.y);
    }
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = px * 0.5;
    ctx.filter = `blur(${(px * 0.06).toFixed(1)}px)`;
    ctx.stroke(wallPath);
    ctx.filter = "none";
    // 4. Thick walls: dark edge, stone body, a lighter top.
    ctx.strokeStyle = "#1c1a17";
    ctx.lineWidth = px * 0.34;
    ctx.stroke(wallPath);
    ctx.strokeStyle = WALL[style];
    ctx.lineWidth = px * 0.26;
    ctx.stroke(wallPath);
    ctx.strokeStyle = shade(WALL[style], 0.12);
    ctx.lineWidth = px * 0.1;
    ctx.stroke(wallPath);
    if (style === "rough") {
      // Lumpy rock along cave walls.
      let s = hash(doc.seed, 99);
      for (const e of walls) {
        s = hash(s, e.c, e.r, e.dir);
        const t = (s % 1000) / 1000;
        ctx.fillStyle = shade(WALL.rough, ((s >> 10) % 100) / 500 - 0.1);
        ctx.beginPath();
        ctx.ellipse(e.a.x + (e.b.x - e.a.x) * t, e.a.y + (e.b.y - e.a.y) * t, px * 0.2, px * 0.15, t * 6, 0, 7);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 5. Doors over the wall line.
  for (const e of edges) {
    if (e.kind !== "door") continue;
    drawDoor(ctx, e.a, e.b, px);
  }

  // 6. Props (DM-only props only in the DM view).
  for (const p of doc.props) {
    if (p.dm && !o.dm) continue;
    ctx.save();
    ctx.translate(p.x * px, p.y * px);
    ctx.rotate((p.rot * Math.PI) / 180);
    if (p.s && p.s !== 1) ctx.scale(p.s, p.s);
    drawProp(ctx, p.kind, px, hash(doc.seed, p.x * 100, p.y * 100));
    ctx.restore();
  }

  // 7. Dwarven Forge outlines, true size (1 cell = 1 inch on a calibrated TV). Players see them so
  // everyone knows where the real pieces go.
  for (const d of doc.df) {
    const piece = DF_PIECES[d.piece];
    if (!piece) continue;
    const w = (d.rot % 180 ? piece.h : piece.w) * px;
    const h = (d.rot % 180 ? piece.w : piece.h) * px;
    ctx.save();
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = Math.max(2, px * 0.05);
    ctx.setLineDash([px * 0.18, px * 0.1]);
    ctx.strokeRect(d.x * px - w / 2, d.y * px - h / 2, w, h);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(242,177,60,0.10)";
    ctx.fillRect(d.x * px - w / 2, d.y * px - h / 2, w, h);
    ctx.restore();
  }

  if (o.dm) drawDmLayer(ctx, doc, px, edges);
}

function drawDoor(ctx: Ctx, a: { x: number; y: number }, b: { x: number; y: number }, px: number) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  ctx.save();
  ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  ctx.fillStyle = "#7a5230";
  ctx.strokeStyle = "#2a1c10";
  ctx.lineWidth = Math.max(1, px * 0.03);
  ctx.beginPath();
  ctx.roundRect(-len * 0.38, -px * 0.11, len * 0.76, px * 0.22, px * 0.03);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  for (const f of [-0.15, 0.15]) {
    ctx.beginPath();
    ctx.moveTo(len * f, -px * 0.11);
    ctx.lineTo(len * f, px * 0.11);
    ctx.stroke();
  }
  ctx.restore();
}

/** DM layer: purple wash on secret areas, an "S" on secret doors, red traps, note pins. */
function drawDmLayer(ctx: Ctx, doc: BuildDoc, px: number, edges: ReturnType<typeof edgesOf>) {
  const secret: number[] = [];
  for (let i = 0; i < doc.secret.length; i++) if (doc.secret[i] === "1" && isFloor(doc.floor[i])) secret.push(i);
  ctx.save();
  if (secret.length) {
    ctx.fillStyle = "rgba(140,90,200,0.28)";
    ctx.fill(cellPath(doc, px, secret));
  }
  ctx.font = `700 ${Math.round(px * 0.32)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const e of edges) {
    if (e.kind !== "secret") continue;
    const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 };
    ctx.fillStyle = "#7c4dcc";
    ctx.beginPath();
    ctx.arc(m.x, m.y, px * 0.2, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText("S", m.x, m.y + px * 0.01);
  }
  for (const m of doc.marks) {
    const x = m.x * px;
    const y = m.y * px;
    if (m.kind === "trap") {
      ctx.strokeStyle = "#d33";
      ctx.lineWidth = px * 0.06;
      ctx.beginPath();
      ctx.moveTo(x - px * 0.25, y - px * 0.25);
      ctx.lineTo(x + px * 0.25, y + px * 0.25);
      ctx.moveTo(x + px * 0.25, y - px * 0.25);
      ctx.lineTo(x - px * 0.25, y + px * 0.25);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#2f6fd1";
      ctx.beginPath();
      ctx.arc(x, y, px * 0.16, 0, 7);
      ctx.fill();
    }
    if (m.text) {
      ctx.font = `600 ${Math.round(px * 0.22)}px system-ui, sans-serif`;
      ctx.lineWidth = px * 0.06;
      ctx.strokeStyle = "rgba(0,0,0,0.75)";
      ctx.strokeText(m.text, x, y + px * 0.42);
      ctx.fillStyle = "#fff";
      ctx.fillText(m.text, x, y + px * 0.42);
    }
  }
  ctx.restore();
  void idx;
}

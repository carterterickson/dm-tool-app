// Starting points for "Build here" (Carter's main complaint: starting from a blank square).
// Each template is a generator: same seed, same map; "Reroll" picks a new seed. Pure, unit-tested.

import { between, pick, rng } from "./rng";
import { blankDoc, cellCenterPx, cycleEdge, dirCount, edgeKey, floorAt, idx, inside, isFloor, markSecret, neighbor, newPartId, paint, rectCells, type BuildDoc, type FloorCode, type Prop } from "./doc";

export type TemplateKey = "crypt" | "cave" | "tavern" | "road" | "clearing" | "blank";

export const TEMPLATES: { key: TemplateKey; label: string; hint: string }[] = [
  { key: "crypt", label: "Crypt", hint: "Stone rooms, corridors, a hidden vault" },
  { key: "cave", label: "Cave", hint: "Winding caverns with a pool" },
  { key: "tavern", label: "Tavern", hint: "Common room, bar, kitchen, yard" },
  { key: "road", label: "Road", hint: "A forest road for ambushes and travel" },
  { key: "clearing", label: "Forest clearing", hint: "Camp in a ring of trees" },
  { key: "blank", label: "Blank room", hint: "One stone room to paint from" },
];

const SIZE: Record<TemplateKey, [number, number]> = { crypt: [30, 22], cave: [28, 22], tavern: [24, 18], road: [30, 20], clearing: [24, 20], blank: [16, 12] };

/** Center of a cell in cell units (what props and marks store). */
function at(doc: BuildDoc, c: number, r: number) {
  const m = cellCenterPx(doc, 1, c, r);
  return { x: m.x, y: m.y };
}

function prop(doc: BuildDoc, kind: string, c: number, r: number, extra: Partial<Prop> = {}): Prop {
  return { id: newPartId("p"), kind, ...at(doc, c, r), rot: 0, ...extra };
}

function room(doc: BuildDoc, c0: number, r0: number, w: number, h: number, code: FloorCode): BuildDoc {
  return paint(doc, rectCells(doc, c0, r0, c0 + w - 1, r0 + h - 1), code);
}

/** An L-shaped corridor between two cells, one cell wide. Returns its cells in walking order. */
function corridor(doc: BuildDoc, a: [number, number], b: [number, number], code: FloorCode, r: () => number): { doc: BuildDoc; path: [number, number][] } {
  const path: [number, number][] = [];
  const mid: [number, number] = r() < 0.5 ? [b[0], a[1]] : [a[0], b[1]];
  const walk = (p: [number, number], q: [number, number]) => {
    const steps = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
    for (let k = 0; k <= steps; k++) {
      const c = p[0] + Math.sign(q[0] - p[0]) * Math.min(k, Math.abs(q[0] - p[0]));
      const rr = p[1] + Math.sign(q[1] - p[1]) * Math.min(k, Math.abs(q[1] - p[1]));
      const last = path[path.length - 1];
      if (!last || last[0] !== c || last[1] !== rr) path.push([c, rr]);
    }
  };
  walk(a, mid);
  walk(mid, b);
  // On hexes a straight run down one column zigzags; add the cell between when two steps don't touch.
  const joined: [number, number][] = [];
  for (const p of path) {
    const last = joined[joined.length - 1];
    if (last && dirTo(doc, last, p) < 0) {
      const fill: [number, number] = [p[0] + (last[1] & 1 ? 1 : -1) * 0, last[1]];
      for (const f of [[p[0], last[1]], [last[0], p[1]], [p[0] - 1, last[1]], [p[0] + 1, last[1]]] as [number, number][])
        if (dirTo(doc, last, f) >= 0 && dirTo(doc, f, p) >= 0) {
          joined.push(f);
          break;
        }
      void fill;
    }
    joined.push(p);
  }
  return { doc: paint(doc, joined.filter(([c, rr]) => inside(doc, c, rr)).map(([c, rr]) => idx(doc, c, rr)), code), path: joined };
}

/** The direction from cell a to its neighbor b, or -1. */
function dirTo(doc: BuildDoc, a: [number, number], b: [number, number]): number {
  for (let dir = 0; dir < dirCount(doc.shape); dir++) {
    const [nc, nr] = neighbor(doc.shape, a[0], a[1], dir);
    if (nc === b[0] && nr === b[1]) return dir;
  }
  return -1;
}

function setEdge(doc: BuildDoc, a: [number, number], b: [number, number], kind: "wall" | "door" | "secret"): BuildDoc {
  const dir = dirTo(doc, a, b);
  return dir < 0 ? doc : { ...doc, edges: { ...doc.edges, [edgeKey(doc.shape, a[0], a[1], dir)]: kind } };
}

/** Walls every edge between cells in A and floor cells outside A. */
function wallAround(doc: BuildDoc, inA: (c: number, r: number) => boolean): BuildDoc {
  const edges = { ...doc.edges };
  for (let r = 0; r < doc.rows; r++)
    for (let c = 0; c < doc.cols; c++) {
      if (!inA(c, r)) continue;
      for (let dir = 0; dir < dirCount(doc.shape); dir++) {
        const [nc, nr] = neighbor(doc.shape, c, r, dir);
        if (!inA(nc, nr) && isFloor(floorAt(doc, nc, nr))) edges[edgeKey(doc.shape, c, r, dir)] = "wall";
      }
    }
  return { ...doc, edges };
}

type Rect = { c: number; r: number; w: number; h: number };
const within = (q: Rect) => (c: number, r: number) => c >= q.c && c < q.c + q.w && r >= q.r && r < q.r + q.h;
const centerOf = (q: Rect): [number, number] => [q.c + Math.floor(q.w / 2), q.r + Math.floor(q.h / 2)];

function crypt(doc: BuildDoc, r: () => number): BuildDoc {
  const rooms: Rect[] = [];
  for (let tries = 0; tries < 200 && rooms.length < 6; tries++) {
    const w = Math.round(between(r, 4, 8));
    const h = Math.round(between(r, 4, 7));
    const q = { c: Math.round(between(r, 1, doc.cols - w - 1)), r: Math.round(between(r, 1, doc.rows - h - 1)), w, h };
    if (rooms.some((o) => q.c < o.c + o.w + 2 && o.c < q.c + q.w + 2 && q.r < o.r + o.h + 2 && o.r < q.r + q.h + 2)) continue;
    rooms.push(q);
  }
  rooms.sort((a, b) => a.c - b.c);
  for (const q of rooms) doc = room(doc, q.c, q.r, q.w, q.h, "f");
  // Corridors join each room to the next; the last room is the hidden vault.
  const vault = rooms[rooms.length - 1];
  const corridorFloor: FloorCode = "c";
  const doors: { a: [number, number]; b: [number, number]; kind: "door" | "secret" }[] = [];
  for (let i = 1; i < rooms.length; i++) {
    const before = doc.floor;
    const made = corridor(doc, centerOf(rooms[i - 1]), centerOf(rooms[i]), corridorFloor, r);
    doc = made.doc;
    // A door just outside each end of the corridor.
    const inA = within(rooms[i - 1]);
    const inB = within(rooms[i]);
    const out = made.path.findIndex(([c, rr]) => !inA(c, rr));
    const last = made.path.length - 1 - [...made.path].reverse().findIndex(([c, rr]) => !inB(c, rr));
    const end = i === rooms.length - 1 ? "secret" : "door";
    const at = (k: number) => made.path[k];
    if (out >= 0 && last >= out) {
      if (last - out >= 2) doors.push({ a: at(out), b: at(out + 1), kind: "door" }, { a: at(last - 1), b: at(last), kind: end });
      else if (last - out === 1) doors.push({ a: at(out), b: at(last), kind: end });
      else if (at(out + 1)) doors.push({ a: at(out), b: at(out + 1), kind: end });
    }
    // Corridors never repaint rooms.
    const a = doc.floor.split("");
    for (const q of rooms) for (let rr = q.r; rr < q.r + q.h; rr++) for (let c = q.c; c < q.c + q.w; c++) a[idx(doc, c, rr)] = before[idx(doc, c, rr)] === "." ? "f" : before[idx(doc, c, rr)];
    doc = { ...doc, floor: a.join("") };
  }
  for (const d of doors) doc = setEdge(doc, d.a, d.b, d.kind);
  if (vault) doc = markSecret(doc, rectCells(doc, vault.c, vault.r, vault.c + vault.w - 1, vault.r + vault.h - 1), true);
  const props: Prop[] = [];
  rooms.forEach((q, i) => {
    const [cc, cr] = centerOf(q);
    if (i === rooms.length - 1) {
      props.push(prop(doc, "sarcophagus", cc, cr), prop(doc, "chest", q.c + 1, q.r + 1));
      return;
    }
    if (i === 0) props.push(prop(doc, "stairs", q.c + 1, q.r + 1));
    const kind = pick(r, ["pillars", "tombs", "altar", "rubble"] as const);
    if (kind === "pillars") props.push(prop(doc, "pillar", q.c + 1, q.r + 1), prop(doc, "pillar", q.c + q.w - 2, q.r + 1), prop(doc, "pillar", q.c + 1, q.r + q.h - 2), prop(doc, "pillar", q.c + q.w - 2, q.r + q.h - 2));
    if (kind === "tombs") for (let c = q.c + 1; c < q.c + q.w - 1; c += 2) props.push(prop(doc, "sarcophagus", c, q.r + 1, { s: 0.8 }));
    if (kind === "altar") props.push(prop(doc, "altar", cc, q.r + 1), prop(doc, "torch", q.c, q.r), prop(doc, "torch", q.c + q.w - 1, q.r));
    if (kind === "rubble") props.push(prop(doc, "rubble", cc, cr), prop(doc, "bones", q.c + 1, q.r + q.h - 2));
  });
  return { ...doc, props, marks: rooms[1] ? [{ id: newPartId("m"), kind: "trap", ...at(doc, ...centerOf(rooms[1])), text: "Pit trap" }] : [] };
}

function cave(doc: BuildDoc, r: () => number): BuildDoc {
  // Cellular automaton: random fill, then smooth a few times.
  let open = Array.from({ length: doc.cols * doc.rows }, (_, i) => {
    const c = i % doc.cols;
    const rr = Math.floor(i / doc.cols);
    return c > 0 && rr > 0 && c < doc.cols - 1 && rr < doc.rows - 1 && r() < 0.56;
  });
  for (let step = 0; step < 5; step++) {
    open = open.map((_, i) => {
      const c = i % doc.cols;
      const rr = Math.floor(i / doc.cols);
      // Hexes count their 6 neighbors; squares count all 8 around them (sides and corners).
      let n = 0;
      const near: [number, number][] =
        doc.shape === "hex"
          ? Array.from({ length: dirCount(doc.shape) }, (_, dir) => neighbor(doc.shape, c, rr, dir))
          : [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([dc, dr]) => [c + dc, rr + dr] as [number, number]);
      for (const [nc, nr] of near) if (inside(doc, nc, nr) && open[idx(doc, nc, nr)]) n++;
      const [keep, born] = doc.shape === "hex" ? [3, 4] : [4, 5];
      const edge = c === 0 || rr === 0 || c === doc.cols - 1 || rr === doc.rows - 1;
      return !edge && (open[i] ? n >= keep : n >= born);
    });
  }
  // Keep the biggest connected cave.
  const seen = new Uint8Array(open.length);
  let best: number[] = [];
  for (let s = 0; s < open.length; s++) {
    if (!open[s] || seen[s]) continue;
    const group: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      group.push(i);
      for (let dir = 0; dir < dirCount(doc.shape); dir++) {
        const [nc, nr] = neighbor(doc.shape, i % doc.cols, Math.floor(i / doc.cols), dir);
        if (!inside(doc, nc, nr)) continue;
        const j = idx(doc, nc, nr);
        if (open[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    if (group.length > best.length) best = group;
  }
  doc = paint(doc, best, "r");
  // A pool somewhere inside.
  const center = best[Math.floor(r() * best.length)];
  const cc = center % doc.cols;
  const cr = Math.floor(center / doc.cols);
  const pool = best.filter((i) => Math.hypot((i % doc.cols) - cc, Math.floor(i / doc.cols) - cr) < 2.2);
  doc = paint(doc, pool, "w");
  const props: Prop[] = [];
  for (let k = 0; k < Math.round(best.length / 18); k++) {
    const i = best[Math.floor(r() * best.length)];
    if (doc.floor[i] !== "r") continue;
    props.push(prop(doc, pick(r, ["rock", "rubble", "rock", "boulder", "bones"]), i % doc.cols, Math.floor(i / doc.cols), { rot: Math.round(r() * 360) }));
  }
  return { ...doc, props };
}

function tavern(doc: BuildDoc, r: () => number): BuildDoc {
  const b = { c: 3, r: 3, w: 18, h: 11 };
  doc = room(doc, b.c, b.r, b.w, b.h, "p");
  // Kitchen behind an inner wall with a door.
  const kx = b.c + 12;
  // Every edge from the common room into the kitchen is wall (on hexes that includes the diagonals), bar one door.
  const inKitchen = (c: number, rr: number) => c >= kx && c < b.c + b.w && rr >= b.r && rr < b.r + b.h;
  const edges = { ...doc.edges };
  for (let rr = b.r; rr < b.r + b.h; rr++)
    for (let c = b.c; c < kx; c++)
      for (let dir = 0; dir < dirCount(doc.shape); dir++) {
        const [nc, nr] = neighbor(doc.shape, c, rr, dir);
        if (inKitchen(nc, nr)) edges[edgeKey(doc.shape, c, rr, dir)] = "wall";
      }
  edges[edgeKey(doc.shape, kx - 1, b.r + 3, 0)] = "door";
  doc = { ...doc, edges };
  doc = paint(doc, rectCells(doc, kx, b.r, b.c + b.w - 1, b.r + b.h - 1), "f");
  // Front door to the yard and a dirt path to the edge.
  const doorRow = b.r + b.h - 1;
  const doorCol = b.c + 5;
  doc = paint(doc, rectCells(doc, doorCol - 1, doorRow + 1, doorCol + 1, doc.rows - 1), "d");
  doc = wallAround(doc, within(b));
  doc = cycleEdge(doc, doorCol, doorRow, 1, "door");
  const props: Prop[] = [
    prop(doc, "counter", b.c + 7, b.r + 1),
    prop(doc, "barrel", b.c + 10, b.r + 1),
    prop(doc, "barrel", b.c + 10, b.r + 2),
    prop(doc, "hearth", b.c + 1, b.r + 5, { rot: 90 }),
    prop(doc, "rug", b.c + 4, b.r + 5),
    prop(doc, "hearth", kx + 4, b.r + 1),
    prop(doc, "table", kx + 3, b.r + 6),
    prop(doc, "shelf", kx + 3, b.r + b.h - 1),
    prop(doc, "sack", kx + 5, b.r + 8),
    prop(doc, "crate", kx + 1, b.r + 9),
    prop(doc, "well", b.c + b.w + 1, b.r + b.h + 2),
    prop(doc, "cart", b.c - 1, b.r + b.h + 2, { rot: 20 }),
  ];
  for (let k = 0; k < 5; k++) {
    const c = b.c + 3 + (k % 3) * 3;
    const rr = b.r + 4 + Math.floor(k / 3) * 3;
    props.push(prop(doc, pick(r, ["roundtable", "table"]), c, rr));
  }
  for (let k = 0; k < 6; k++) props.push(prop(doc, pick(r, ["tree", "bush", "pine"]), Math.round(between(r, 0, doc.cols - 1)), pick(r, [0, 1, doc.rows - 1])));
  return { ...doc, props };
}

/** A winding path of `code` cells from the left edge to the right, `width` cells wide. */
function windingPath(doc: BuildDoc, r: () => number, code: FloorCode, width: number): { doc: BuildDoc; path: [number, number][] } {
  const path: [number, number][] = [];
  let row = Math.round(doc.rows / 2 + between(r, -2, 2));
  const cells: number[] = [];
  for (let c = 0; c < doc.cols; c++) {
    if (c % 3 === 0) row = Math.max(2, Math.min(doc.rows - 3, row + Math.round(between(r, -1.4, 1.4))));
    path.push([c, row]);
    for (let w = -Math.floor(width / 2); w <= Math.floor((width - 1) / 2); w++) if (inside(doc, c, row + w)) cells.push(idx(doc, c, row + w));
  }
  return { doc: paint(doc, cells, code), path };
}

function road(doc: BuildDoc, r: () => number): BuildDoc {
  const made = windingPath(doc, r, "d", 3);
  doc = made.doc;
  const onRoad = new Set(made.path.flatMap(([c, rr]) => [-2, -1, 0, 1, 2].map((w) => `${c},${rr + w}`)));
  const props: Prop[] = [];
  for (let k = 0; k < 34; k++) {
    const c = Math.round(between(r, 0, doc.cols - 1));
    const rr = Math.round(between(r, 0, doc.rows - 1));
    if (onRoad.has(`${c},${rr}`)) continue;
    props.push(prop(doc, pick(r, ["tree", "tree", "pine", "bush", "bush", "rock", "boulder"]), c, rr, { rot: Math.round(r() * 360) }));
  }
  const mid = made.path[Math.floor(made.path.length / 2)];
  props.push(prop(doc, "log", mid[0] + 2, mid[1], { rot: 80 }), prop(doc, "cart", mid[0] - 4, mid[1], { rot: 90 }));
  return { ...doc, props, marks: [{ id: newPartId("m"), kind: "note", ...at(doc, mid[0] + 3, mid[1] - 3), text: "Ambush" }] };
}

function clearing(doc: BuildDoc, r: () => number): BuildDoc {
  const cc = doc.cols / 2;
  const cr = doc.rows / 2;
  const dirt: number[] = [];
  for (let rr = 0; rr < doc.rows; rr++)
    for (let c = 0; c < doc.cols; c++) {
      const d = Math.hypot(c - cc, (rr - cr) * 1.1);
      if (d < 2.4 + r() * 0.8) dirt.push(idx(doc, c, rr));
    }
  doc = paint(doc, dirt, "d");
  doc = windingPath(doc, r, "d", 2).doc;
  const props: Prop[] = [prop(doc, "campfire", Math.floor(cc), Math.floor(cr)), prop(doc, "log", Math.floor(cc), Math.floor(cr) + 2), prop(doc, "tent", Math.floor(cc) - 4, Math.floor(cr) - 2), prop(doc, "tent", Math.floor(cc) + 4, Math.floor(cr) - 3, { rot: 15 }), prop(doc, "sack", Math.floor(cc) + 3, Math.floor(cr) + 1)];
  for (let k = 0; k < 60; k++) {
    const a = r() * Math.PI * 2;
    const d = between(r, 7, 14);
    const c = Math.round(cc + Math.cos(a) * d);
    const rr = Math.round(cr + Math.sin(a) * d * 0.8);
    if (!inside(doc, c, rr) && !inside(doc, c - 1, rr - 1)) continue;
    if (isFloor(floorAt(doc, c, rr))) continue;
    props.push(prop(doc, pick(r, ["tree", "pine", "tree", "bush", "rock"]), c, rr, { rot: Math.round(r() * 360) }));
  }
  return { ...doc, props };
}

/** A new map from a template. Hexes by default (Carter's pick); pass shape "square" for Dwarven Forge. */
export function fromTemplate(key: TemplateKey, seed: number, over: Partial<Pick<BuildDoc, "shape" | "lines" | "name">> = {}): BuildDoc {
  const [cols, rows] = SIZE[key] ?? SIZE.blank;
  const r = rng(seed);
  const label = TEMPLATES.find((t) => t.key === key)?.label ?? "Map";
  const outdoor = key === "road" || key === "clearing";
  let doc = blankDoc({ cols, rows, seed, template: key, name: over.name ?? label, shape: over.shape ?? "hex", lines: over.lines ?? "etched", ground: outdoor ? "grass" : key === "tavern" ? "grass" : "rock", walls: outdoor ? "none" : key === "cave" ? "rough" : key === "tavern" ? "wood" : "stone" });
  switch (key) {
    case "crypt":
      return crypt(doc, r);
    case "cave":
      return cave(doc, r);
    case "tavern":
      return tavern(doc, r);
    case "road":
      return road(doc, r);
    case "clearing":
      return clearing(doc, r);
    default:
      doc = room(doc, 2, 2, cols - 4, rows - 4, "f");
      return doc;
  }
}

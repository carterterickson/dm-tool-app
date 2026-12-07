// Props for built maps, drawn top-down with a soft contact shadow. No light effects: torches are
// drawn as objects and nothing is darkened (dnd-map-builder decision, round 2). Sizes in cells.

import { between, rng, hash } from "./rng";
import { shade } from "./textures";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type PropDef = { label: string; group: "Furniture" | "Dungeon" | "Outdoors" | "Stores"; w: number; h: number };

export const PROPS: Record<string, PropDef> = {
  crate: { label: "Crate", group: "Stores", w: 0.9, h: 0.9 },
  barrel: { label: "Barrel", group: "Stores", w: 0.8, h: 0.8 },
  sack: { label: "Sacks", group: "Stores", w: 0.9, h: 0.7 },
  chest: { label: "Chest", group: "Stores", w: 0.9, h: 0.6 },
  table: { label: "Table", group: "Furniture", w: 2, h: 1 },
  roundtable: { label: "Round table", group: "Furniture", w: 1.3, h: 1.3 },
  chair: { label: "Chair", group: "Furniture", w: 0.5, h: 0.5 },
  bench: { label: "Bench", group: "Furniture", w: 2, h: 0.45 },
  bed: { label: "Bed", group: "Furniture", w: 1, h: 2 },
  counter: { label: "Bar counter", group: "Furniture", w: 4, h: 0.8 },
  shelf: { label: "Bookshelf", group: "Furniture", w: 2, h: 0.5 },
  hearth: { label: "Hearth", group: "Furniture", w: 2, h: 1 },
  rug: { label: "Rug", group: "Furniture", w: 2.5, h: 1.6 },
  pillar: { label: "Pillar", group: "Dungeon", w: 0.8, h: 0.8 },
  sarcophagus: { label: "Sarcophagus", group: "Dungeon", w: 1, h: 2 },
  altar: { label: "Altar", group: "Dungeon", w: 2, h: 1 },
  statue: { label: "Statue", group: "Dungeon", w: 1, h: 1 },
  stairs: { label: "Stairs", group: "Dungeon", w: 1, h: 2 },
  rubble: { label: "Rubble", group: "Dungeon", w: 1.4, h: 1.2 },
  torch: { label: "Torch", group: "Dungeon", w: 0.35, h: 0.35 },
  bones: { label: "Bones", group: "Dungeon", w: 0.8, h: 0.6 },
  tree: { label: "Tree", group: "Outdoors", w: 2.6, h: 2.6 },
  pine: { label: "Pine", group: "Outdoors", w: 2, h: 2 },
  bush: { label: "Bush", group: "Outdoors", w: 1.1, h: 1.1 },
  rock: { label: "Rock", group: "Outdoors", w: 1, h: 0.8 },
  boulder: { label: "Boulder", group: "Outdoors", w: 2, h: 1.7 },
  campfire: { label: "Campfire", group: "Outdoors", w: 1, h: 1 },
  tent: { label: "Tent", group: "Outdoors", w: 2, h: 2 },
  cart: { label: "Cart", group: "Outdoors", w: 1.4, h: 2.4 },
  well: { label: "Well", group: "Outdoors", w: 1.4, h: 1.4 },
  log: { label: "Fallen log", group: "Outdoors", w: 3, h: 0.6 },
};

const WOOD = "#8a6238";
const STONE = "#8d887f";

// A soft drop shadow from three offset passes. No canvas blur filter: some browsers blur the whole
// canvas for every prop, which froze the map maker on maps with many props.
function shadow(ctx: Ctx, draw: () => void, size: number) {
  ctx.save();
  ctx.fillStyle = "#000";
  for (const [k, a] of [[1.4, 0.1], [1, 0.12], [0.6, 0.14]] as const) {
    ctx.save();
    ctx.translate(size * 0.06 * k, size * 0.08 * k);
    ctx.globalAlpha = a;
    draw();
    ctx.restore();
  }
  ctx.restore();
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, rad: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

/**
 * Draws a prop centered at (0, 0) in a context already translated and rotated to its spot.
 * `cell` = pixels per cell. `seed` varies trees, rocks and rubble.
 */
export function drawProp(ctx: Ctx, kind: string, cell: number, seed: number) {
  const d = PROPS[kind];
  if (!d) return;
  const w = d.w * cell;
  const h = d.h * cell;
  const r = rng(hash(seed, kind.length));
  const lw = Math.max(1, cell * 0.02);
  ctx.lineWidth = lw;
  ctx.lineJoin = "round";
  switch (kind) {
    case "crate": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = WOOD;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = shade(WOOD, -0.5);
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2 + w * 0.1, -h / 2 + h * 0.1, w * 0.8, h * 0.8);
      ctx.beginPath();
      ctx.moveTo(-w / 2 + w * 0.1, -h / 2 + h * 0.1);
      ctx.lineTo(w / 2 - w * 0.1, h / 2 - h * 0.1);
      ctx.stroke();
      return;
    }
    case "barrel": {
      shadow(ctx, () => (ctx.beginPath(), ctx.arc(0, 0, w / 2, 0, 7), ctx.fill()), cell);
      ctx.fillStyle = shade(WOOD, 0.05);
      ctx.beginPath();
      ctx.arc(0, 0, w / 2, 0, 7);
      ctx.fill();
      ctx.strokeStyle = "#3a3530";
      ctx.lineWidth = lw * 2;
      ctx.stroke();
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.33, 0, 7);
      ctx.stroke();
      ctx.strokeStyle = shade(WOOD, -0.35);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * w * 0.1, -w * 0.3);
        ctx.lineTo(i * w * 0.1, w * 0.3);
        ctx.stroke();
      }
      return;
    }
    case "sack": {
      for (const [x, y, s] of [[-0.2, 0, 0.32], [0.18, -0.05, 0.3], [0, 0.15, 0.28]] as const) {
        shadow(ctx, () => (ctx.beginPath(), ctx.ellipse(x * cell, y * cell, s * cell, s * cell * 0.85, 0, 0, 7), ctx.fill()), cell);
        ctx.fillStyle = shade("#b59a6b", between(r, -0.1, 0.05));
        ctx.beginPath();
        ctx.ellipse(x * cell, y * cell, s * cell, s * cell * 0.85, r(), 0, 7);
        ctx.fill();
        ctx.strokeStyle = "#6e5b3c";
        ctx.stroke();
      }
      return;
    }
    case "chest": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = "#6b4426";
      rrect(ctx, -w / 2, -h / 2, w, h, cell * 0.05);
      ctx.fill();
      ctx.strokeStyle = "#2b2118";
      ctx.stroke();
      ctx.fillStyle = "#b08d3c";
      ctx.fillRect(-w / 2, -h * 0.06, w, h * 0.12);
      ctx.fillRect(-w * 0.06, -h * 0.15, w * 0.12, h * 0.3);
      return;
    }
    case "table":
    case "bench":
    case "counter":
    case "shelf": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      const base = kind === "counter" ? "#6d4a2c" : kind === "shelf" ? "#5e3f25" : WOOD;
      ctx.fillStyle = base;
      rrect(ctx, -w / 2, -h / 2, w, h, cell * 0.04);
      ctx.fill();
      ctx.strokeStyle = shade(base, -0.5);
      ctx.stroke();
      ctx.strokeStyle = shade(base, -0.25);
      const lines = kind === "shelf" ? 0 : Math.max(1, Math.round(h / (cell * 0.25)));
      for (let i = 1; i < lines; i++) {
        ctx.beginPath();
        ctx.moveTo(-w / 2, -h / 2 + (h * i) / lines);
        ctx.lineTo(w / 2, -h / 2 + (h * i) / lines);
        ctx.stroke();
      }
      if (kind === "shelf") {
        const colors = ["#7a2e2e", "#2e4a7a", "#4f6b2e", "#7a6a2e", "#5a2e7a"];
        let x = -w / 2 + cell * 0.05;
        while (x < w / 2 - cell * 0.1) {
          const bw = cell * between(r, 0.06, 0.12);
          ctx.fillStyle = colors[Math.floor(r() * colors.length)];
          ctx.fillRect(x, -h / 2 + cell * 0.06, bw, h - cell * 0.12);
          x += bw + cell * 0.01;
        }
      }
      if (kind === "table") {
        ctx.fillStyle = "#d8d2c4";
        ctx.beginPath();
        ctx.arc(-w * 0.25, 0, cell * 0.1, 0, 7);
        ctx.arc(w * 0.2, -h * 0.1, cell * 0.08, 0, 7);
        ctx.fill();
      }
      return;
    }
    case "roundtable": {
      shadow(ctx, () => (ctx.beginPath(), ctx.arc(0, 0, w / 2, 0, 7), ctx.fill()), cell);
      ctx.fillStyle = WOOD;
      ctx.beginPath();
      ctx.arc(0, 0, w / 2, 0, 7);
      ctx.fill();
      ctx.strokeStyle = shade(WOOD, -0.5);
      ctx.stroke();
      ctx.strokeStyle = shade(WOOD, -0.2);
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.32, 0, 7);
      ctx.stroke();
      return;
    }
    case "chair": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = shade(WOOD, -0.1);
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = shade(WOOD, -0.4);
      ctx.fillRect(-w / 2, -h / 2, w, h * 0.25);
      return;
    }
    case "bed": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = WOOD;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = "#e6dfcf";
      ctx.fillRect(-w / 2 + cell * 0.08, -h / 2 + cell * 0.08, w - cell * 0.16, h * 0.22);
      ctx.fillStyle = "#6c3b3b";
      ctx.fillRect(-w / 2 + cell * 0.05, -h / 2 + h * 0.35, w - cell * 0.1, h * 0.6);
      return;
    }
    case "hearth": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = "#6f6a62";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = "#3b3833";
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = "#2a2522";
      ctx.fillRect(-w * 0.3, -h * 0.25, w * 0.6, h * 0.5);
      logsAndFlame(ctx, cell, 0.6);
      return;
    }
    case "rug": {
      ctx.fillStyle = "#7d3a33";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = "#caa15a";
      ctx.lineWidth = cell * 0.05;
      ctx.strokeRect(-w / 2 + cell * 0.12, -h / 2 + cell * 0.12, w - cell * 0.24, h - cell * 0.24);
      ctx.fillStyle = "#3f2a4a";
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.22, h * 0.22, 0, 0, 7);
      ctx.fill();
      return;
    }
    case "pillar":
    case "statue": {
      shadow(ctx, () => (ctx.beginPath(), ctx.arc(0, 0, w / 2, 0, 7), ctx.fill()), cell);
      ctx.fillStyle = STONE;
      if (kind === "pillar") {
        ctx.beginPath();
        ctx.arc(0, 0, w / 2, 0, 7);
        ctx.fill();
      } else ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = "#45413b";
      ctx.lineWidth = lw * 1.5;
      ctx.stroke();
      if (kind === "statue") ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = shade(STONE, kind === "statue" ? -0.15 : 0.15);
      ctx.beginPath();
      ctx.arc(-w * 0.08, -h * 0.08, w * (kind === "statue" ? 0.28 : 0.3), 0, 7);
      ctx.fill();
      return;
    }
    case "sarcophagus":
    case "altar": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = shade(STONE, -0.05);
      rrect(ctx, -w / 2, -h / 2, w, h, cell * 0.08);
      ctx.fill();
      ctx.strokeStyle = "#45413b";
      ctx.lineWidth = lw * 1.5;
      ctx.stroke();
      ctx.lineWidth = lw;
      ctx.strokeStyle = shade(STONE, -0.3);
      rrect(ctx, -w / 2 + cell * 0.1, -h / 2 + cell * 0.1, w - cell * 0.2, h - cell * 0.2, cell * 0.05);
      ctx.stroke();
      if (kind === "altar") {
        ctx.fillStyle = "#e9dfc6";
        for (const x of [-0.6, 0.6]) {
          ctx.beginPath();
          ctx.arc(x * cell, 0, cell * 0.08, 0, 7);
          ctx.fill();
        }
      }
      return;
    }
    case "stairs": {
      ctx.fillStyle = "#7a756c";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      const steps = 7;
      for (let i = 0; i < steps; i++) {
        ctx.fillStyle = shade("#7a756c", -0.08 * i);
        ctx.fillRect(-w / 2, -h / 2 + (h * i) / steps, w, h / steps - lw);
      }
      ctx.strokeStyle = "#3b3833";
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      return;
    }
    case "rubble":
    case "rock":
    case "boulder": {
      const n = kind === "rubble" ? 7 : 1;
      for (let i = 0; i < n; i++) {
        const s = kind === "rubble" ? cell * between(r, 0.12, 0.3) : Math.min(w, h) / 2;
        const x = kind === "rubble" ? between(r, -0.4, 0.4) * w : 0;
        const y = kind === "rubble" ? between(r, -0.35, 0.35) * h : 0;
        const pts = Array.from({ length: 8 }, (_, k) => {
          const a = (k / 8) * Math.PI * 2;
          const rr = s * between(r, 0.75, 1.15) * (kind === "rubble" ? 1 : k % 2 ? w / Math.min(w, h) : 1);
          return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * (h / w)];
        });
        const path = () => {
          ctx.beginPath();
          pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
          ctx.closePath();
        };
        shadow(ctx, () => (path(), ctx.fill()), cell);
        ctx.fillStyle = shade("#8a857b", between(r, -0.15, 0.05));
        path();
        ctx.fill();
        ctx.strokeStyle = "#3e3a34";
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.15)";
        ctx.beginPath();
        ctx.ellipse(x - s * 0.25, y - s * 0.25, s * 0.4, s * 0.25, -0.6, 0, 7);
        ctx.fill();
      }
      return;
    }
    case "torch": {
      ctx.fillStyle = "#3b2a1a";
      ctx.fillRect(-w * 0.15, -w * 0.5, w * 0.3, w);
      ctx.fillStyle = "#f2a73b";
      ctx.beginPath();
      ctx.ellipse(0, -w * 0.15, w * 0.32, w * 0.42, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.ellipse(0, -w * 0.1, w * 0.15, w * 0.22, 0, 0, 7);
      ctx.fill();
      return;
    }
    case "bones": {
      ctx.strokeStyle = "#e4dccb";
      ctx.lineCap = "round";
      ctx.lineWidth = cell * 0.06;
      for (let i = 0; i < 4; i++) {
        const a = r() * Math.PI;
        const l = cell * between(r, 0.15, 0.3);
        const x = between(r, -0.25, 0.25) * cell;
        const y = between(r, -0.2, 0.2) * cell;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        ctx.stroke();
      }
      ctx.fillStyle = "#e4dccb";
      ctx.beginPath();
      ctx.arc(cell * 0.2, -cell * 0.1, cell * 0.12, 0, 7);
      ctx.fill();
      return;
    }
    case "tree":
    case "pine":
    case "bush": {
      const rad = w / 2;
      const lobes = kind === "pine" ? 10 : kind === "bush" ? 6 : 8;
      shadow(ctx, () => (ctx.beginPath(), ctx.arc(cell * 0.1, cell * 0.12, rad, 0, 7), ctx.fill()), cell * 2);
      const base = kind === "pine" ? "#2f5032" : kind === "bush" ? "#4c6e32" : "#3f6630";
      for (let layer = 0; layer < 3; layer++) {
        const lr = rad * (1 - layer * 0.25);
        ctx.fillStyle = shade(base, -0.15 + layer * 0.12);
        ctx.beginPath();
        for (let k = 0; k <= lobes; k++) {
          const a = (k / lobes) * Math.PI * 2 + layer;
          const rr = lr * (kind === "pine" ? (k % 2 ? 0.7 : 1) : between(r, 0.82, 1));
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(x, y);
          else if (kind === "pine") ctx.lineTo(x, y);
          else {
            const pa = ((k - 0.5) / lobes) * Math.PI * 2 + layer;
            ctx.quadraticCurveTo(Math.cos(pa) * lr * 1.15, Math.sin(pa) * lr * 1.15, x, y);
          }
        }
        ctx.closePath();
        ctx.fill();
      }
      return;
    }
    case "log": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = "#6a4a2d";
      rrect(ctx, -w / 2, -h / 2, w, h, h / 2);
      ctx.fill();
      ctx.strokeStyle = "#3a2817";
      ctx.stroke();
      ctx.fillStyle = "#a98258";
      ctx.beginPath();
      ctx.ellipse(w / 2 - h * 0.3, 0, h * 0.25, h * 0.42, 0, 0, 7);
      ctx.fill();
      return;
    }
    case "campfire": {
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        ctx.fillStyle = shade(STONE, between(r, -0.2, 0.1));
        ctx.beginPath();
        ctx.arc(Math.cos(a) * w * 0.38, Math.sin(a) * w * 0.38, w * 0.1, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = "#2a2420";
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.27, 0, 7);
      ctx.fill();
      logsAndFlame(ctx, cell, 0.8);
      return;
    }
    case "tent": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = "#a99067";
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(w / 2, -h / 2);
      ctx.lineTo(w / 2, h / 2);
      ctx.lineTo(-w / 2, h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#8c7550";
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(0, -h / 2);
      ctx.lineTo(0, h / 2);
      ctx.lineTo(-w / 2, h / 2);
      ctx.fill();
      ctx.strokeStyle = "#4d3f2a";
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(0, h / 2);
      ctx.stroke();
      return;
    }
    case "cart": {
      shadow(ctx, () => ctx.fillRect(-w / 2, -h / 2, w, h), cell);
      ctx.fillStyle = "#3a2c1d";
      ctx.fillRect(-w / 2 - cell * 0.08, -h * 0.15, cell * 0.12, h * 0.3);
      ctx.fillRect(w / 2 - cell * 0.04, -h * 0.15, cell * 0.12, h * 0.3);
      ctx.fillStyle = WOOD;
      ctx.fillRect(-w / 2 + cell * 0.05, -h / 2 + h * 0.15, w - cell * 0.1, h * 0.85);
      ctx.strokeStyle = shade(WOOD, -0.5);
      ctx.strokeRect(-w / 2 + cell * 0.05, -h / 2 + h * 0.15, w - cell * 0.1, h * 0.85);
      ctx.beginPath();
      ctx.moveTo(-w * 0.15, -h / 2 + h * 0.15);
      ctx.lineTo(-w * 0.15, -h / 2);
      ctx.moveTo(w * 0.15, -h / 2 + h * 0.15);
      ctx.lineTo(w * 0.15, -h / 2);
      ctx.stroke();
      return;
    }
    case "well": {
      shadow(ctx, () => (ctx.beginPath(), ctx.arc(0, 0, w / 2, 0, 7), ctx.fill()), cell);
      ctx.fillStyle = STONE;
      ctx.beginPath();
      ctx.arc(0, 0, w / 2, 0, 7);
      ctx.fill();
      ctx.strokeStyle = "#45413b";
      ctx.stroke();
      ctx.fillStyle = "#1f3440";
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.32, 0, 7);
      ctx.fill();
      return;
    }
  }
}

function logsAndFlame(ctx: Ctx, cell: number, s: number) {
  ctx.strokeStyle = "#4a3320";
  ctx.lineCap = "round";
  ctx.lineWidth = cell * 0.08 * s;
  ctx.beginPath();
  ctx.moveTo(-cell * 0.2 * s, -cell * 0.12 * s);
  ctx.lineTo(cell * 0.2 * s, cell * 0.12 * s);
  ctx.moveTo(-cell * 0.2 * s, cell * 0.12 * s);
  ctx.lineTo(cell * 0.2 * s, -cell * 0.12 * s);
  ctx.stroke();
  ctx.fillStyle = "#e8792c";
  ctx.beginPath();
  ctx.arc(0, 0, cell * 0.14 * s, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#fcd34d";
  ctx.beginPath();
  ctx.arc(0, 0, cell * 0.07 * s, 0, 7);
  ctx.fill();
}

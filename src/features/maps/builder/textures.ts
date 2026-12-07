// Floor and ground textures for built maps, drawn as shapes so they stay sharp at any size.
// Patterns are laid over the whole map at once, so no two cells look alike and nothing repeats
// cell by cell (Carter's "not a bathroom floor" rule). Seeded: the same map always draws the same.

import { between, hash, rng } from "./rng";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Box = { x: number; y: number; w: number; h: number };

/** "#8d8779" lightened (+) or darkened (-) by `amt` (-1..1). */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function blotches(ctx: Ctx, b: Box, cell: number, base: string, seed: number, perCell: number, size: [number, number], spread = 0.12, alpha = 0.18) {
  const r = rng(seed);
  const count = Math.round(((b.w * b.h) / (cell * cell)) * perCell);
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * between(r, 0.4, 1);
    ctx.fillStyle = shade(base, between(r, -spread, spread));
    ctx.beginPath();
    ctx.ellipse(b.x + r() * b.w, b.y + r() * b.h, cell * between(r, size[0], size[1]), cell * between(r, size[0], size[1]), r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function speckle(ctx: Ctx, b: Box, cell: number, color: string, seed: number, perCell: number, size: number, alpha: number) {
  const r = rng(seed);
  const count = Math.round(((b.w * b.h) / (cell * cell)) * perCell);
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * between(r, 0.3, 1);
    const s = cell * size * between(r, 0.5, 1.5);
    ctx.fillRect(b.x + r() * b.w, b.y + r() * b.h, s, s);
  }
  ctx.globalAlpha = 1;
}

/** Irregular stone slabs in uneven rows, like a dungeon floor. */
function flagstone(ctx: Ctx, b: Box, cell: number, base: string, seed: number, scale = 1) {
  const r = rng(seed);
  ctx.fillStyle = shade(base, -0.45);
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const gap = cell * 0.035;
  let y = b.y - r() * cell * 0.5;
  while (y < b.y + b.h) {
    const h = cell * between(r, 0.5, 0.95) * scale;
    let x = b.x - r() * cell;
    while (x < b.x + b.w) {
      const w = cell * between(r, 0.6, 1.45) * scale;
      const j = () => between(r, -1, 1) * cell * 0.04;
      ctx.fillStyle = shade(base, between(r, -0.12, 0.1));
      ctx.beginPath();
      ctx.moveTo(x + gap + j(), y + gap + j());
      ctx.lineTo(x + w - gap + j(), y + gap + j());
      ctx.lineTo(x + w - gap + j(), y + h - gap + j());
      ctx.lineTo(x + gap + j(), y + h - gap + j());
      ctx.closePath();
      ctx.fill();
      // A soft worn patch on some slabs.
      if (r() < 0.35) {
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = shade(base, between(r, -0.3, 0.3));
        ctx.beginPath();
        ctx.ellipse(x + w * between(r, 0.3, 0.7), y + h * between(r, 0.3, 0.7), w * 0.3, h * 0.25, r() * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // An occasional crack.
      if (r() < 0.12) {
        ctx.strokeStyle = shade(base, -0.5);
        ctx.lineWidth = Math.max(1, cell * 0.012);
        ctx.beginPath();
        let cx = x + w * r();
        let cy = y + gap;
        ctx.moveTo(cx, cy);
        for (let k = 0; k < 4; k++) {
          cx += between(r, -0.15, 0.15) * w;
          cy += h / 4;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
      x += w;
    }
    y += h;
  }
  speckle(ctx, b, cell, "#000", seed + 7, 30, 0.02, 0.12);
}

function cobble(ctx: Ctx, b: Box, cell: number, base: string, seed: number) {
  const r = rng(seed);
  ctx.fillStyle = shade(base, -0.5);
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const step = cell * 0.3;
  for (let y = b.y - step; y < b.y + b.h + step; y += step * 0.9)
    for (let x = b.x - step; x < b.x + b.w + step; x += step) {
      const cx = x + between(r, -0.2, 0.2) * step + (Math.round(y / step) % 2) * step * 0.5;
      const cy = y + between(r, -0.2, 0.2) * step;
      ctx.fillStyle = shade(base, between(r, -0.15, 0.12));
      ctx.beginPath();
      ctx.ellipse(cx, cy, step * between(r, 0.38, 0.5), step * between(r, 0.34, 0.46), r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.ellipse(cx - step * 0.1, cy - step * 0.12, step * 0.16, step * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
}

function brick(ctx: Ctx, b: Box, cell: number, base: string, seed: number) {
  const r = rng(seed);
  ctx.fillStyle = shade(base, -0.5);
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const h = cell * 0.25;
  const gap = cell * 0.025;
  let row = 0;
  for (let y = b.y; y < b.y + b.h; y += h, row++) {
    let x = b.x - (row % 2 ? cell * 0.25 : 0) - r() * cell * 0.1;
    while (x < b.x + b.w) {
      const w = cell * between(r, 0.42, 0.58);
      ctx.fillStyle = shade(base, between(r, -0.14, 0.1));
      ctx.fillRect(x + gap, y + gap, w - gap * 2, h - gap * 2);
      x += w;
    }
  }
  speckle(ctx, b, cell, "#000", seed + 3, 25, 0.02, 0.15);
}

function planks(ctx: Ctx, b: Box, cell: number, base: string, seed: number) {
  const r = rng(seed);
  ctx.fillStyle = shade(base, -0.55);
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const h = cell * 0.32;
  const gap = cell * 0.02;
  for (let y = b.y - r() * h; y < b.y + b.h; y += h) {
    let x = b.x - r() * cell * 2;
    while (x < b.x + b.w) {
      const w = cell * between(r, 1.6, 4.2);
      const tone = between(r, -0.13, 0.1);
      ctx.fillStyle = shade(base, tone);
      ctx.fillRect(x + gap, y + gap, w - gap * 2, h - gap * 2);
      // Grain.
      ctx.strokeStyle = shade(base, tone - 0.18);
      ctx.lineWidth = Math.max(0.5, cell * 0.006);
      ctx.globalAlpha = 0.6;
      for (let g = 0; g < 3; g++) {
        const gy = y + h * between(r, 0.2, 0.8);
        ctx.beginPath();
        ctx.moveTo(x + gap, gy);
        ctx.bezierCurveTo(x + w * 0.3, gy + between(r, -1, 1) * h * 0.15, x + w * 0.7, gy + between(r, -1, 1) * h * 0.15, x + w - gap, gy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = shade(base, -0.6);
      for (const nx of [x + cell * 0.12, x + w - cell * 0.12]) {
        ctx.beginPath();
        ctx.arc(nx, y + h * 0.5, cell * 0.018, 0, Math.PI * 2);
        ctx.fill();
      }
      x += w;
    }
  }
}

function soil(ctx: Ctx, b: Box, cell: number, base: string, seed: number, pebbles: boolean) {
  ctx.fillStyle = base;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  blotches(ctx, b, cell, base, seed, 1.2, [0.4, 1.4], 0.12, 0.35);
  blotches(ctx, b, cell, base, seed + 1, 6, [0.05, 0.25], 0.18, 0.3);
  if (pebbles) {
    const r = rng(seed + 2);
    const count = Math.round(((b.w * b.h) / (cell * cell)) * 1.5);
    for (let i = 0; i < count; i++) {
      const x = b.x + r() * b.w;
      const y = b.y + r() * b.h;
      const s = cell * between(r, 0.03, 0.08);
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath();
      ctx.ellipse(x + s * 0.3, y + s * 0.3, s, s * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade("#8f8676", between(r, -0.2, 0.2));
      ctx.beginPath();
      ctx.ellipse(x, y, s, s * 0.8, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  speckle(ctx, b, cell, "#000", seed + 9, 40, 0.015, 0.15);
}

function grass(ctx: Ctx, b: Box, cell: number, base: string, seed: number) {
  ctx.fillStyle = base;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  blotches(ctx, b, cell, base, seed, 1, [0.6, 1.8], 0.14, 0.4);
  blotches(ctx, b, cell, base, seed + 1, 10, [0.06, 0.2], 0.2, 0.35);
  // Tufts.
  const r = rng(seed + 2);
  const count = Math.round(((b.w * b.h) / (cell * cell)) * 14);
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const x = b.x + r() * b.w;
    const y = b.y + r() * b.h;
    ctx.strokeStyle = shade(base, between(r, -0.25, 0.2));
    ctx.lineWidth = Math.max(0.6, cell * 0.012);
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + between(r, -0.7, 0.7);
      const l = cell * between(r, 0.05, 0.11);
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function water(ctx: Ctx, b: Box, cell: number, base: string, seed: number) {
  ctx.fillStyle = base;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  blotches(ctx, b, cell, base, seed, 0.8, [0.6, 1.6], 0.1, 0.35);
  const r = rng(seed + 1);
  const count = Math.round(((b.w * b.h) / (cell * cell)) * 2);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = Math.max(0.8, cell * 0.015);
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const x = b.x + r() * b.w;
    const y = b.y + r() * b.h;
    const l = cell * between(r, 0.15, 0.4);
    ctx.beginPath();
    ctx.moveTo(x - l, y);
    ctx.quadraticCurveTo(x, y - l * 0.25, x + l, y);
    ctx.stroke();
  }
}

/** Dark solid rock: calm and readable, with faint texture. */
function rock(ctx: Ctx, b: Box, cell: number, base: string, seed: number) {
  ctx.fillStyle = base;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  blotches(ctx, b, cell, base, seed, 1.2, [0.3, 0.9], 0.15, 0.18);
  speckle(ctx, b, cell, "#000", seed + 5, 30, 0.02, 0.2);
}

export function drawTexture(ctx: Ctx, code: string, b: Box, cell: number, base: string, seed: number) {
  // The slab and plank loops step by the cell size; a zero or broken size would never end.
  if (!(cell > 0) || !(b.w > 0) || !(b.h > 0)) return;
  const s = hash(seed, code.charCodeAt(0));
  switch (code) {
    case "f":
      return flagstone(ctx, b, cell, base, s);
    case "c":
      return cobble(ctx, b, cell, base, s);
    case "b":
      return brick(ctx, b, cell, base, s);
    case "p":
      return planks(ctx, b, cell, base, s);
    case "r":
      return flagstone(ctx, b, cell, base, s, 1.8), blotches(ctx, b, cell, base, s + 4, 1.2, [0.3, 1], 0.2, 0.4);
    case "d":
    case "dirt":
      return soil(ctx, b, cell, base, s, true);
    case "s":
    case "sand":
      return soil(ctx, b, cell, base, s, false);
    case "g":
    case "grass":
      return grass(ctx, b, cell, base, s);
    case "w":
    case "water":
      return water(ctx, b, cell, base, s);
    default:
      return rock(ctx, b, cell, base, s);
  }
}

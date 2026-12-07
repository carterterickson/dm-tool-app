"use client";

// True size on the table TV (dnd-map-builder plan: 1 grid cell = 1 inch, matching minis and
// Dwarven Forge). The TV measures itself once with a credit card held to the screen; after that
// a map shows at real size, centred where the DM is looking. Kept on the TV device only.

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Grid } from "@/features/maps/geometry";

const KEY = "dm-tool-tv-ppi";
const ON = "dm-tool-tv-true-size";
/** A bank card is 3.370 × 2.125 inches (ISO/IEC 7810 ID-1). */
export const CARD_IN = { w: 3.37, h: 2.125 };

type View = { x: number; y: number; w: number; h: number };

/**
 * The part of the map to show so one cell is one inch: `screen` in CSS pixels, `ppi` CSS pixels per
 * inch. Centred on the DM's view (or the whole map). Pure, unit-tested.
 */
export function trueSizeView(view: View, grid: Pick<Grid, "size">, screen: { w: number; h: number }, ppi: number): View {
  const w = (screen.w / ppi) * grid.size;
  const h = (screen.h / ppi) * grid.size;
  const cx = view.x + view.w / 2;
  const cy = view.y + view.h / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

const listeners = new Set<() => void>();
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

export function useTrueSize() {
  const ppi = Number(useSyncExternalStore(subscribe, () => read(KEY) ?? "0", () => "0")) || 0;
  const on = useSyncExternalStore(subscribe, () => read(ON) === "1", () => false);
  const [screen, setScreen] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const f = () => setScreen({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return { ppi, on: on && ppi > 0, screen, setOn: (v: boolean) => write(ON, v ? "1" : "0"), setPpi: (v: number) => write(KEY, String(Math.round(v * 100) / 100)) };
}

/** Hold a bank card to the screen and grow or shrink the box until it matches. */
export function Calibrate({ ppi, onSave, onClose }: { ppi: number; onSave: (ppi: number) => void; onClose: () => void }) {
  const [v, setV] = useState(ppi || 96);
  const btn = "min-h-12 min-w-12 rounded-md border border-white/30 bg-black/60 px-4 text-lg text-white";
  return (
    <div role="dialog" aria-label="Measure this screen" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-6 bg-black/90 p-6 text-center text-white">
      <p className="max-w-xl text-xl">Hold a bank card flat against the screen. Make the box exactly the size of the card.</p>
      <div aria-label="Card outline" className="rounded-xl border-4 border-amber-300" style={{ width: CARD_IN.w * v, height: CARD_IN.h * v }} />
      <div className="flex items-center gap-3">
        <button type="button" className={btn} onClick={() => setV((x) => Math.max(20, x - 2))} aria-label="Much smaller">
          −−
        </button>
        <button type="button" className={btn} onClick={() => setV((x) => Math.max(20, x - 0.25))} aria-label="Smaller">
          −
        </button>
        <input type="range" min={20} max={300} step={0.25} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Card size" className="w-64" />
        <button type="button" className={btn} onClick={() => setV((x) => Math.min(300, x + 0.25))} aria-label="Bigger">
          +
        </button>
        <button type="button" className={btn} onClick={() => setV((x) => Math.min(300, x + 2))} aria-label="Much bigger">
          ++
        </button>
      </div>
      <p className="text-white/60">{(v / 96).toFixed(2)}× normal size</p>
      <div className="flex gap-3">
        <button type="button" className={btn} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={`${btn} border-amber-300 bg-amber-300 text-black`} onClick={() => onSave(v)}>
          Save
        </button>
      </div>
    </div>
  );
}

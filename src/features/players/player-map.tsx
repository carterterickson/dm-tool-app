"use client";

import Link from "next/link";
import { useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { FeatureShapes } from "@/features/maps/world-map";
import type { Feature } from "@/features/maps/world";
import { wikiHref } from "./wiki";

type View = { x: number; y: number; w: number; h: number };

/**
 * A world map as players see it (T-10.02.04): only the pins, regions, routes and party marker
 * the server let through. Drag to pan, pinch or buttons to zoom, tap a pin for its name and,
 * when the player knows that place, a link to its wiki page.
 */
export function PlayerMap({
  campaignId,
  map,
  known,
}: {
  campaignId: string;
  map: { id: string; name: string; url: string | null; width: number; height: number; features: Feature[] };
  /** Entity ids in this player's wiki; pins linked to anything else get no link. */
  known: string[];
}) {
  const full: View = { x: 0, y: 0, w: map.width, h: map.height };
  const [view, setView] = useState<View>(full);
  const [picked, setPicked] = useState<Feature | null>(null);
  // A press that barely moves is a tap (selects the feature under it); anything else pans,
  // even when it starts on a region that fills the screen.
  const drag = useRef<{ id: number; x: number; y: number; v: View; feature: string | null; moved: boolean } | null>(null);
  const svg = useRef<SVGSVGElement | null>(null);
  // Twice the TV size: pins must be big enough to tap on a phone.
  const unit = Math.max(map.width, map.height) / 120;
  const knownSet = new Set(known);

  const zoom = (f: number) =>
    setView((v) => {
      const w = Math.min(map.width, Math.max(map.width / 8, v.w / f));
      const h = (w / v.w) * v.h;
      return clamp({ x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h });
    });
  const clamp = (v: View): View => ({
    ...v,
    x: Math.min(Math.max(v.x, 0), Math.max(0, map.width - v.w)),
    y: Math.min(Math.max(v.y, 0), Math.max(0, map.height - v.h)),
  });

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    const feature = (e.target as Element).closest("[data-feature]")?.getAttribute("data-feature") ?? null;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, v: view, feature, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !svg.current) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.moved = true;
    const r = svg.current.getBoundingClientRect();
    const scale = Math.max(d.v.w / r.width, d.v.h / r.height);
    setView(clamp({ ...d.v, x: d.v.x - (e.clientX - d.x) * scale, y: d.v.y - (e.clientY - d.y) * scale }));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) setPicked(d.feature ? (map.features.find((f) => f.id === d.feature) ?? null) : null);
  };

  return (
    <div className="flex flex-col gap-2">
      <svg
        ref={svg}
        role="img"
        aria-label={`Map of ${map.name}`}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-[60vh] w-full touch-none rounded-lg border border-border bg-surface-2"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.25 : 0.8)}
      >
        <rect width={map.width} height={map.height} fill="#111" />
        {map.url && <image href={map.url} width={map.width} height={map.height} preserveAspectRatio="none" />}
        <FeatureShapes features={map.features} unit={unit * Math.max(0.5, view.w / map.width)} selected={picked?.id ?? null} />
      </svg>
      <div className="flex items-center gap-2">
        <p role="status" className="min-w-0 flex-1 truncate text-sm">
          {picked ? (
            picked.entityId && knownSet.has(picked.entityId) ? (
              <Link href={wikiHref(campaignId, picked.entityId)} className="font-medium underline">
                {picked.label}
              </Link>
            ) : (
              <span className="font-medium">{picked.kind === "party" ? "Your party" : picked.label}</span>
            )
          ) : (
            <span className="text-muted">Click or tap a pin to see its name.</span>
          )}
        </p>
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.5)} className={`${buttonQuiet} min-w-11 px-0 text-lg`}>
          −
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => zoom(1.5)} className={`${buttonQuiet} min-w-11 px-0 text-lg`}>
          +
        </button>
        <button type="button" onClick={() => setView(full)} className={`${buttonQuiet} px-3`}>
          Fit
        </button>
      </div>
    </div>
  );
}

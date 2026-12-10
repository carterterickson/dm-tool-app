"use client";

import Link from "next/link";
import { useState } from "react";
import type { DisplayScene } from "@/features/display/protocol";
import { HandoutView } from "@/features/handouts/handout-view";
import { DrawingShape } from "@/features/maps/battle-map";
import { FeatureShapes } from "@/features/maps/world-map";
import { playHref } from "./wiki";
import { readNudge } from "@/features/cockpit/run-blocks";

/** A nudge; a Reveal from Run links straight to the entry in the player wiki (Stage 4). */
function NudgeText({ campaignId, text }: { campaignId: string; text: string }) {
  const n = readNudge(text);
  return (
    <p className="text-base">
      {n.text}
      {n.entityId && (
        <>
          {" "}
          <Link href={`/play/${campaignId}/wiki/${n.entityId}`} className="font-semibold underline">
            Read it
          </Link>
        </>
      )}
    </p>
  );
}

type Tab = "map" | "order";

/**
 * A player's phone during play (T-10.09.02): the live map with fog, the initiative order,
 * and links to handouts and the "my turn" card. Pure view; LivePhone feeds it.
 */
export function PhoneScreen({
  campaignId,
  scene,
  initiative,
  frameUrl,
  nudge,
  connected,
  initialTab = "map",
}: {
  campaignId: string;
  scene: DisplayScene | null;
  initiative: DisplayScene | null;
  frameUrl: string | null;
  nudge?: { text: string } | null;
  connected: boolean;
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [zoom, setZoom] = useState(1);
  const tabBtn = (t: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      aria-pressed={tab === t}
      className={`min-h-11 flex-1 rounded-md text-sm font-medium ${tab === t ? "bg-accent-soft text-text" : "text-muted"}`}
    >
      {label}
    </button>
  );
  // Nothing on the table yet: say so plainly instead of "Connecting…" over a black box (first-time review, fix 10).
  const idle = !scene && !initiative;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight">At the table</h1>
        <span role="status" className={`flex items-center gap-1.5 text-xs ${connected && !idle ? "text-good" : "text-muted"}`}>
          <span className={`size-2 rounded-full ${connected && !idle ? "bg-good" : "bg-muted"}`} aria-hidden />
          {idle ? "No game running" : connected ? "Live" : "Connecting…"}
        </span>
      </div>
      {idle && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-surface px-4 py-10 text-center">
          <p className="font-semibold">No game running right now</p>
          <p className="max-w-sm text-sm text-muted">When your DM starts the session, the map and turn order show up here on their own.</p>
        </div>
      )}

      {nudge && (
        <div role="alert" className="rounded-lg border border-dm-only-line bg-dm-only-soft p-3 text-dm-only">
          <p className="text-xs font-semibold uppercase tracking-wide">Just for you</p>
          <NudgeText campaignId={campaignId} text={nudge.text} />
        </div>
      )}

      <div className={`flex gap-1 rounded-lg border border-border bg-surface p-1 lg:hidden ${idle ? "hidden" : ""}`}>
        {tabBtn("map", "Map")}
        {tabBtn("order", "Turn order")}
      </div>

      {/* Laptop: map and turn order side by side, no tabs. */}
      <div className={`grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start ${idle ? "hidden" : ""}`}>
        <div className={`flex-col gap-2 ${tab === "map" ? "flex" : "hidden lg:flex"}`}>
          <div
            aria-label="Table view"
            className="relative h-[60vh] overflow-auto rounded-lg border border-border bg-black lg:h-[72vh]"
            style={{ touchAction: "pan-x pan-y pinch-zoom" }}
          >
            <div style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }} className="min-h-full min-w-full">
              <SceneView scene={scene} frameUrl={frameUrl} />
            </div>
          </div>
          {scene?.mode === "map" && (
            <div className="flex items-center justify-end gap-2">
              <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(1, z / 1.5))} className="min-h-11 min-w-11 rounded-md border border-border bg-surface text-lg">
                −
              </button>
              <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(6, z * 1.5))} className="min-h-11 min-w-11 rounded-md border border-border bg-surface text-lg">
                +
              </button>
            </div>
          )}
        </div>
        <div className={`flex-col gap-3 ${tab === "order" ? "flex" : "hidden lg:flex"}`}>
          <h2 className="hidden text-sm font-semibold lg:block">Turn order</h2>
          <Order scene={initiative} />
          <div className="grid grid-cols-2 gap-2 max-lg:hidden">
        <Link href={playHref(campaignId, "/aids")} className="flex min-h-11 items-center justify-center rounded-md border border-border bg-surface text-sm font-medium">
          My turn card
        </Link>
        <Link href={playHref(campaignId, "/handouts")} className="flex min-h-11 items-center justify-center rounded-md border border-border bg-surface text-sm font-medium">
          Handouts
        </Link>
      </div>
        </div>
      </div>

      <div className={`grid grid-cols-2 gap-2 ${idle ? "" : "lg:hidden"}`}>
        <Link href={playHref(campaignId, "/aids")} className="flex min-h-11 items-center justify-center rounded-md border border-border bg-surface text-sm font-medium">
          My turn card
        </Link>
        <Link href={playHref(campaignId, "/handouts")} className="flex min-h-11 items-center justify-center rounded-md border border-border bg-surface text-sm font-medium">
          Handouts
        </Link>
      </div>
    </div>
  );
}

function Order({ scene }: { scene: DisplayScene | null }) {
  if (!scene || scene.mode !== "initiative") {
    return <p className="text-sm text-muted">No fight right now. The turn order shows here when combat starts.</p>;
  }
  return (
    <section aria-label="Turn order" className="flex flex-col gap-2">
      <p className="text-sm text-muted">Round {scene.round || 1}</p>
      <ol className="flex flex-col gap-1.5">
        {scene.rows.map((r, i) => (
          <li
            key={i}
            aria-current={r.active ? "step" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-md border px-3 ${r.active ? "border-warn bg-accent-soft font-semibold" : "border-border bg-surface"}`}
          >
            <span className={`size-3 shrink-0 rounded-full ${r.side === "foe" ? "bg-foe" : r.side === "ally" ? "bg-good" : "bg-pc"}`} aria-hidden />
            <span className={`flex-1 ${r.band === "down" ? "text-muted line-through" : ""}`}>{r.name}</span>
            {r.active && <span className="text-xs">Now</span>}
            {r.band === "bloodied" && <span className="text-xs text-bad">Bloodied</span>}
            {r.band === "down" && <span className="text-xs text-muted">Down</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function SceneView({ scene, frameUrl }: { scene: DisplayScene | null; frameUrl: string | null }) {
  if (!scene || scene.mode === "blackout") {
    return <div className="flex size-full min-h-[60vh] items-center justify-center p-6 text-center text-white/60">{scene ? "" : "Waiting for your DM…"}</div>;
  }
  if (scene.mode === "title") {
    return (
      <div className="flex size-full min-h-[60vh] flex-col items-center justify-center gap-2 p-6 text-center text-white">
        <p className="text-2xl font-semibold">{scene.title}</p>
        {scene.subtitle && <p className="text-white/70">{scene.subtitle}</p>}
      </div>
    );
  }
  if (scene.mode === "image") {
    return (
      <figure className="flex size-full min-h-[60vh] flex-col items-center justify-center gap-2 p-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- signed or data URLs */}
        <img src={scene.src} alt={scene.caption ?? "Shown on the TV"} className="max-h-[54vh] max-w-full object-contain" />
        {scene.caption && <figcaption className="text-sm text-white/80">{scene.caption}</figcaption>}
      </figure>
    );
  }
  if (scene.mode === "handout") {
    return (
      <div className="flex size-full min-h-[60vh] items-center justify-center p-3">
        <HandoutView h={scene.handout} className="w-full max-w-sm text-sm" />
      </div>
    );
  }
  if (scene.mode === "initiative") return <div className="p-3 text-white"><Order scene={scene} /></div>;
  if (scene.mode === "model") {
    return <div className="flex size-full min-h-[60vh] items-center justify-center p-6 text-center text-white/80">{scene.caption || "Look at the TV"}</div>;
  }
  const vb = scene.view ? `${scene.view.x} ${scene.view.y} ${scene.view.w} ${scene.view.h}` : `0 0 ${scene.width} ${scene.height}`;
  return (
    <svg aria-label={scene.features?.length ? "World map" : "Battle map"} viewBox={vb} className="size-full min-h-[60vh]" preserveAspectRatio="xMidYMid meet">
      <rect width={scene.width} height={scene.height} fill="#000" />
      {frameUrl && <image href={frameUrl} width={scene.width} height={scene.height} preserveAspectRatio="none" />}
      {scene.features && <FeatureShapes features={scene.features} unit={Math.max(scene.width, scene.height) / 240} />}
      {(scene.drawings ?? []).map((d) => (
        <DrawingShape key={d.id} d={d} sw={scene.grid.size / 18} />
      ))}
      {scene.tokens.map((t) => {
        const r = (t.cells * scene.grid.size) / 2 - 3;
        return (
          <g key={t.id} aria-label={t.name}>
            {t.active && <circle cx={t.x} cy={t.y} r={r + 8} fill="none" stroke="#fcd34d" strokeWidth={6} />}
            <circle cx={t.x} cy={t.y} r={r} fill={t.color} stroke={t.band === "bloodied" ? "#ef4444" : "#fff"} strokeWidth={t.band === "bloodied" ? 5 : 3} opacity={t.band === "down" ? 0.45 : 1} />
            <text x={t.x} y={t.y} dy="0.35em" textAnchor="middle" fontSize={r * 0.8} fontWeight={600} fill="#fff">
              {t.name.slice(0, 2)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

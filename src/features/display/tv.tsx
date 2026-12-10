"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HandoutView } from "@/features/handouts/handout-view";
import { ModelStage } from "@/features/models3d/model-stage";
import { DrawingShape } from "@/features/maps/battle-map";
import { FeatureShapes } from "@/features/maps/world-map";
import { CHANNEL, type DisplayMessage, type DisplayScene } from "./protocol";
import { frameAssembler, newPairCode, openWire, showCode, wireKind } from "./remote";
import { Calibrate, trueSizeView, useTrueSize } from "./true-size";
import { TokenBlood, TokenConditions, TokenLetter } from "@/features/maps/token-marks";

const OWN_CODE = "dm-tool-tv-own-code";

/** This TV's pairing code, kept across reloads so the DM never has to re-pair. */
let cached = "";
function ownCode(): string {
  if (cached) return cached;
  try {
    cached = localStorage.getItem(OWN_CODE) ?? newPairCode();
    localStorage.setItem(OWN_CODE, cached);
  } catch {
    cached ||= newPairCode();
  }
  return cached;
}
const noSubscribe = () => () => {};

type Ping = { id: number; x: number; y: number };

/**
 * The player display (F-08.05): fullscreen, no controls, always dark. Shows whatever the DM
 * last pushed. Reconnects by saying hello whenever it opens or becomes visible again.
 */
export function Tv() {
  const [scene, setScene] = useState<DisplayScene>({ mode: "title", title: "Waiting for the DM", subtitle: "Open a map or press “Show on TV” in the Run screen." });
  const [frame, setFrame] = useState<{ key: string; url: string } | null>(null);
  const [pings, setPings] = useState<Ping[]>([]);
  const [idle, setIdle] = useState(false);
  const [full, setFull] = useState(false);
  const code = useSyncExternalStore(noSubscribe, ownCode, () => "");
  const [linked, setLinked] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const truth = useTrueSize();
  const sceneAt = useRef(0);
  const frames = useRef(new Map<string, string>());
  // What this TV shows at true size, in inches: told to the DM so their map can draw a TV box (#434).
  const trueSize = truth.on && truth.screen.w ? { w: +(truth.screen.w / truth.ppi).toFixed(2), h: +(truth.screen.h / truth.ppi).toFixed(2) } : null;
  const sizeKey = trueSize ? `${trueSize.w}x${trueSize.h}` : "";
  const sizeRef = useRef(trueSize);
  const helloRef = useRef<() => void>(() => {});
  const sizeOut = useRef<() => void>(() => {});
  useEffect(() => {
    const handle = (m: DisplayMessage) => {
      if (m.type === "scene") {
        if (m.at < sceneAt.current) return;
        sceneAt.current = m.at;
        setScene(m.scene);
        setLinked(true);
        sizeOut.current();
      } else if (m.type === "frame") {
        const key = `${m.mapId}:${m.frame}`;
        if (frames.current.has(key)) return;
        const url = URL.createObjectURL(m.blob);
        frames.current.set(key, url);
        // Keep the last few frames; drop older object URLs.
        for (const [k, u] of frames.current) {
          if (frames.current.size <= 4) break;
          URL.revokeObjectURL(u);
          frames.current.delete(k);
        }
        setFrame({ key, url });
      } else if (m.type === "ask") {
        sizeOut.current();
        helloRef.current();
      } else if (m.type === "ping") {
        const p = { id: m.at + Math.random(), x: m.x, y: m.y };
        setPings((all) => [...all, p]);
        setTimeout(() => setPings((all) => all.filter((q) => q.id !== p.id)), 1600);
      }
    };
    // ?wire=local stands in for a TV on another device (tests): only the paired wire reaches it.
    const solo = new URLSearchParams(location.search).get("wire") === "local";
    const ch = typeof BroadcastChannel === "undefined" || solo ? null : new BroadcastChannel(CHANNEL);
    if (ch) ch.onmessage = (e: MessageEvent<DisplayMessage>) => handle(e.data);
    // Another device can drive this TV with its pairing code.
    const assemble = frameAssembler(handle);
    const wire = code ? openWire(code, (m) => (m.type === "frame-part" ? assemble(m) : handle(m)), wireKind()) : null;
    const hello = () => {
      if (document.visibilityState !== "visible") return;
      const m = { type: "hello", trueSize: sizeRef.current } satisfies DisplayMessage;
      ch?.postMessage(m);
      wire?.post(m);
    };
    helloRef.current = hello;
    // Not gated on visibility: a TV window behind the DM's still reports its size.
    sizeOut.current = () => {
      const m = { type: "size", trueSize: sizeRef.current } satisfies DisplayMessage;
      ch?.postMessage(m);
      wire?.post(m);
    };
    hello();
    sizeOut.current();
    document.addEventListener("visibilitychange", hello);
    return () => {
      document.removeEventListener("visibilitychange", hello);
      // Closed channels throw on post: nothing may call these until the next run sets them.
      helloRef.current = () => {};
      sizeOut.current = () => {};
      ch?.close();
      wire?.close();
    };
  }, [code]);

  // Tell the DM's page whenever true size turns on or off or the screen changes (after the channel
  // effect above, so it always posts on the open channel).
  useEffect(() => {
    sizeRef.current = trueSize;
    sizeOut.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sizeKey stands for trueSize
  }, [sizeKey]);

  // Hide the cursor when it sits still; keep the screen awake.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const move = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 2500);
    };
    move();
    window.addEventListener("pointermove", move);
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    let lock: { release: () => Promise<void> } | undefined;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("fullscreenchange", onFs);
      lock?.release().catch(() => {});
    };
  }, []);

  const mapFrame = scene.mode === "map" && frame?.key === `${scene.mapId}:${scene.frame}` ? frame.url : scene.mode === "map" ? frame?.url : null;

  return (
    <main
      data-theme="dark"
      aria-label="Player display"
      className={`fixed inset-0 flex items-center justify-center overflow-hidden bg-black text-white ${idle ? "cursor-none" : ""}`}
    >
      {scene.mode === "blackout" && <div aria-label="Blackout" className="size-full bg-black" />}

      {(scene.mode === "title" || scene.mode === "image") && scene.weather && <TvWeather kind={scene.weather} />}

      {scene.mode === "title" && (
        <div className="relative z-[1] px-8 text-center">
          <h1 className="text-[clamp(2.5rem,7vw,7rem)] leading-tight font-semibold tracking-tight">{scene.title}</h1>
          {scene.subtitle && <p className="mt-4 text-[clamp(1.1rem,2.4vw,2.2rem)] text-white/70">{scene.subtitle}</p>}
        </div>
      )}

      {scene.mode === "image" && (
        <figure className="relative flex size-full flex-col items-center justify-center gap-4 p-6">
          {scene.pan ? (
            // A living scene: the picture fills the screen and drifts slowly, like a camera panning across a painting.
            // eslint-disable-next-line @next/next/no-img-element -- signed or object URLs
            <img key={scene.src} src={scene.src} alt={scene.caption ?? "Handout"} className="tv-pan absolute inset-0 size-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- signed or object URLs
            <img src={scene.src} alt={scene.caption ?? "Handout"} className="max-h-[88vh] max-w-full object-contain" />
          )}
          {scene.caption && <figcaption className={`relative z-[1] text-2xl text-white/80 ${scene.pan ? "mt-auto rounded-lg bg-black/50 px-4 py-2" : ""}`}>{scene.caption}</figcaption>}
        </figure>
      )}

      {scene.mode === "model" && (
        <figure className="flex size-full flex-col items-center justify-center gap-4 p-6">
          <ModelStage key={scene.src} src={scene.src} poster={scene.poster} alt={scene.caption ?? "3D model"} turntable className="h-[86vh] w-full" />
          {scene.caption && <figcaption className="text-2xl text-white/80">{scene.caption}</figcaption>}
        </figure>
      )}

      {scene.mode === "handout" && <HandoutView h={scene.handout} className="h-[92vh] max-w-[92vw] text-[clamp(1rem,2.2vh,1.8rem)]" />}

      {scene.mode === "initiative" && (
        <section className="w-full max-w-4xl px-8">
          <h1 className="mb-6 text-center text-[clamp(1.5rem,3vw,3rem)] font-semibold">Round {scene.round || 1}</h1>
          <ol className="flex flex-col gap-3">
            {scene.rows.map((r, i) => (
              <li
                key={i}
                className={`flex items-center gap-4 rounded-xl border-2 px-6 py-3 text-[clamp(1.2rem,2.6vw,2.4rem)] ${
                  r.active ? "border-amber-300 bg-amber-300/15" : "border-white/10 bg-white/5"
                }`}
              >
                <span className={`size-4 shrink-0 rounded-full ${r.side === "foe" ? "bg-red-500" : r.side === "ally" ? "bg-emerald-500" : "bg-sky-500"}`} />
                <span className={`flex-1 ${r.band === "down" ? "text-white/40 line-through" : ""}`}>{r.name}</span>
                {r.band === "bloodied" && <span className="text-[0.7em] text-red-300">Bloodied</span>}
                {r.band === "down" && <span className="text-[0.7em] text-white/50">Down</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {scene.mode === "map" && (
        <svg
          aria-label="Battle map"
          viewBox={(() => {
            const v = scene.view ?? { x: 0, y: 0, w: scene.width, h: scene.height };
            // True size: one grid cell = one inch on this screen, centred where the DM is looking.
            // Only when the DM picked 1-inch squares (sends `center`); otherwise the DM's view (#515).
            const t =
              scene.center && truth.on && scene.grid.type !== "none" && truth.screen.w
                ? trueSizeView({ ...scene.center, w: 0, h: 0 }, scene.grid, truth.screen, truth.ppi)
                : v;
            return `${t.x} ${t.y} ${t.w} ${t.h}`;
          })()}
          className="size-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <rect width={scene.width} height={scene.height} fill="#000" />
          {mapFrame && <image href={mapFrame} width={scene.width} height={scene.height} preserveAspectRatio="none" />}
          {scene.features && <FeatureShapes features={scene.features} unit={Math.max(scene.width, scene.height) / 240} />}
          {(scene.drawings ?? []).map((d) => (
            <DrawingShape key={d.id} d={d} sw={scene.grid.size / 18} />
          ))}
          <defs>
            {scene.tokens.map((t) => (
              <clipPath key={t.id} id={`tv-clip-${t.id}`}>
                <circle r={(t.cells * scene.grid.size) / 2 - 3} />
              </clipPath>
            ))}
          </defs>
          {scene.tokens.map((t) => {
            const r = (t.cells * scene.grid.size) / 2 - 3;
            return (
              <g key={t.id} aria-label={t.name} data-tv-token={t.id} transform={`translate(${t.x} ${t.y})`}>
                {t.active && <circle r={r + 8} fill="none" stroke="#fcd34d" strokeWidth={6} className="animate-pulse" />}
                <TokenBlood id={t.id} r={r} level={t.blood ?? 0} clip={`tv-clip-${t.id}`} layer="under" />
                <circle r={r} fill={t.color} stroke="#fff" strokeWidth={3} />
                {t.img ? (
                  <image href={t.img} x={-r} y={-r} width={r * 2} height={r * 2} clipPath={`url(#tv-clip-${t.id})`} preserveAspectRatio="xMidYMid slice" />
                ) : (
                  <text dy="0.35em" textAnchor="middle" fontSize={r * 0.8} fontWeight={600} fill="#fff">
                    {t.name.slice(0, 2)}
                  </text>
                )}
                <TokenBlood id={t.id} r={r} level={t.blood ?? 0} clip={`tv-clip-${t.id}`} />
                <TokenConditions r={r} names={t.conds ?? []} />
                {t.combatantId && <TokenLetter r={r} name={t.name} />}
              </g>
            );
          })}
          {scene.marks?.area && (
            <g data-tv-mark="area" fill="rgba(217,83,79,0.3)" stroke="#d9534f" strokeWidth={scene.grid.size / 14}>
              {scene.marks.area.circle && <circle cx={scene.marks.area.circle.c.x} cy={scene.marks.area.circle.c.y} r={scene.marks.area.circle.r} />}
              {scene.marks.area.poly && <polygon points={scene.marks.area.poly.map((p) => `${p.x},${p.y}`).join(" ")} />}
            </g>
          )}
          {scene.marks?.measure && (
            <g data-tv-mark="measure">
              <line x1={scene.marks.measure.a.x} y1={scene.marks.measure.a.y} x2={scene.marks.measure.b.x} y2={scene.marks.measure.b.y} stroke="#f2c14e" strokeWidth={scene.grid.size / 10} strokeDasharray={`${scene.grid.size / 4} ${scene.grid.size / 6}`} strokeLinecap="round" />
              <text x={scene.marks.measure.b.x + scene.grid.size / 4} y={scene.marks.measure.b.y - scene.grid.size / 4} fontSize={scene.grid.size * 0.6} fontWeight={700} fill="#fff" stroke="#000" strokeWidth={scene.grid.size / 10} paintOrder="stroke">
                {scene.marks.measure.feet} ft
              </text>
            </g>
          )}
          {pings.map((p) => (
            <g key={p.id}>
              <circle cx={p.x} cy={p.y} r={10} fill="none" stroke="#fcd34d" strokeWidth={6}>
                <animate attributeName="r" from="10" to={scene.grid.size * 2.5} dur="1.2s" repeatCount="1" fill="freeze" />
                <animate attributeName="opacity" from="1" to="0" dur="1.2s" repeatCount="1" fill="freeze" />
              </circle>
            </g>
          ))}
        </svg>
      )}

      {scene.mode === "map" && !!scene.turns?.length && (
        // Turn order flags for the table: who is up and who is next, no HP (Dec 10 pick).
        <ol aria-label="Turn order" className="pointer-events-none absolute inset-x-0 top-3 flex justify-center gap-2 px-4">
          {scene.turns.slice(0, 12).map((f, i) => (
            <li
              key={i}
              aria-current={f.active ? "true" : undefined}
              className={`flex max-w-[10rem] items-center gap-2 rounded-full border-2 bg-black/70 py-1 pl-1 pr-3 text-[clamp(0.8rem,1.4vw,1.3rem)] ${
                f.active ? "scale-110 border-amber-300 text-white" : "border-white/20 text-white/75"
              }`}
            >
              <span className="relative size-[1.9em] shrink-0 overflow-hidden rounded-full" style={{ background: f.color }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- token art URLs */}
                {f.img ? <img src={f.img} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-[0.8em] font-semibold">{f.name.slice(0, 2)}</span>}
              </span>
              <span className="truncate">{f.name}</span>
            </li>
          ))}
        </ol>
      )}

      {code && (!linked || (!full && !idle)) && (
        <p
          aria-label="Pairing code"
          className={`absolute left-1/2 -translate-x-1/2 rounded-lg bg-black/60 px-4 py-2 text-center text-white/70 ${linked ? "bottom-4 text-sm" : "bottom-[8vh] text-[clamp(1rem,1.8vw,1.6rem)]"}`}
        >
          TV on another device? On the DM&apos;s screen, enter{" "}
          <span className={`font-mono font-semibold tracking-widest text-white ${linked ? "text-lg" : "text-[1.8em]"}`}>{showCode(code)}</span>
        </p>
      )}

      {measuring && (
        <Calibrate
          ppi={truth.ppi}
          onClose={() => setMeasuring(false)}
          onSave={(v) => {
            truth.setPpi(v);
            truth.setOn(true);
            setMeasuring(false);
          }}
        />
      )}

      {!idle && !measuring && scene.mode === "map" && (
        <div className="absolute bottom-4 left-4 flex gap-2">
          <button type="button" aria-pressed={truth.on} onClick={() => (truth.ppi ? truth.setOn(!truth.on) : setMeasuring(true))} className={`rounded-md border px-4 py-2 text-sm ${truth.on ? "border-amber-300 bg-amber-300/20 text-amber-100" : "border-white/30 bg-black/60 text-white/80"}`}>
            1 cell = 1 inch
          </button>
          <button type="button" onClick={() => setMeasuring(true)} className="rounded-md border border-white/30 bg-black/60 px-4 py-2 text-sm text-white/80">
            Measure screen
          </button>
        </div>
      )}

      {!full && !idle && (
        <button
          type="button"
          onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
          className="absolute right-4 bottom-4 rounded-md border border-white/30 bg-black/60 px-4 py-2 text-sm text-white/80"
        >
          Fullscreen
        </button>
      )}
    </main>
  );
}

/** Embers rise from fixed spots so the TV looks the same on every load. */
const EMBERS = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 0.73) % 9,
  dur: 7 + ((i * 1.9) % 6),
  size: 3 + (i % 3),
}));

/** Rain, fog or embers over the TV picture. Decoration only; stops under reduced motion. */
function TvWeather({ kind }: { kind: "rain" | "fog" | "embers" }) {
  return (
    <div aria-hidden="true" data-weather={kind} className="pointer-events-none absolute inset-0 z-[2] overflow-hidden">
      {kind === "rain" && (
        <>
          <div className="tv-rain absolute -inset-[20%]" />
          <div className="tv-rain tv-rain-far absolute -inset-[20%]" />
        </>
      )}
      {kind === "fog" && (
        <>
          <div className="tv-fog absolute -inset-[30%]" />
          <div className="tv-fog tv-fog-2 absolute -inset-[30%]" />
        </>
      )}
      {kind === "embers" &&
        EMBERS.map((e, i) => (
          <span
            key={i}
            className="tv-ember absolute bottom-[-10px] rounded-full"
            style={{ left: `${e.left}%`, width: e.size, height: e.size, animationDelay: `${e.delay}s`, animationDuration: `${e.dur}s` }}
          />
        ))}
    </div>
  );
}

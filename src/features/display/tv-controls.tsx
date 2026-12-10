"use client";

import { useEffect, useRef, useState } from "react";
import type { CombatState } from "@/features/combat/combat";
import { buttonQuiet, input } from "@/components/ui/styles";
import { tvInitiative, WEATHERS, type DisplayScene, type Weather } from "./protocol";
import type { DisplaySender } from "./sender";
import { TvPairing } from "./tv-pairing";
import { LocalDevNotice } from "@/components/ui/local-dev-notice";
import { LOCAL_MODE } from "@/lib/local-mode";

const small = buttonQuiet.replace("px-4", "px-3");

/**
 * "Show to players" controls (F-05.09): open the TV, then push blackout, a title card,
 * initiative or an image. Maps push themselves from the map page.
 */
export function TvControls({
  tv,
  combat,
  title,
  subtitle,
  images = [],
  openButton = true,
  liveElsewhere = false,
  className = "flex flex-col gap-2",
}: {
  /** The map page draws it as one of its sidebar blocks. */
  className?: string;
  openButton?: boolean;
  /** True while another source (the live map) owns the TV, so atmosphere changes must not replay an old card. */
  liveElsewhere?: boolean;
  tv: DisplaySender;
  combat?: CombatState | null;
  title?: string;
  subtitle?: string;
  images?: { src: string; name: string }[];
}) {
  const [t, setT] = useState(title ?? "");
  const [sub, setSub] = useState(subtitle ?? "");
  const [hideFoes, setHideFoes] = useState(false);
  const [shown, setShown] = useState<string>("");

  // Atmosphere for title cards and pictures (living TV scenes): weather over them, and a slow pan across pictures.
  const [weather, setWeather] = useState<Weather | "">("");
  const [pan, setPan] = useState(true);
  const last = useRef<Extract<DisplayScene, { mode: "title" | "image" }> | null>(null);
  const withMood = (scene: Extract<DisplayScene, { mode: "title" | "image" }>, w = weather, p = pan): DisplayScene => {
    const base = { ...scene, weather: w || undefined };
    return base.mode === "image" ? { ...base, pan: p } : base;
  };
  const showMood = (scene: Extract<DisplayScene, { mode: "title" | "image" }>) => {
    last.current = scene;
    tv.show(withMood(scene));
  };
  /** A change of atmosphere re-sends what the TV shows now, if it came from here. */
  const changeMood = (w: Weather | "", p: boolean) => {
    setWeather(w);
    setPan(p);
    if (last.current) tv.show(withMood(last.current, w, p));
  };

  useEffect(() => {
    if (liveElsewhere) last.current = null;
  }, [liveElsewhere]);

  const say = (what: string) => setShown(what);

  return (
    <section aria-label="Player display" className={className}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{openButton ? "TV" : "Also on the TV"}</h3>
        {openButton && (
          <button type="button" className={small} onClick={tv.openTv}>
            Open TV window
          </button>
        )}
      </div>
      {openButton && <p className="text-xs text-muted">Cast that window to the TV, or drag it to the second screen and press Fullscreen.</p>}
      {openButton && (LOCAL_MODE ? <LocalDevNotice what="A TV on another device" /> : <TvPairing />)}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={small}
          onClick={() => {
            last.current = null;
            tv.show({ mode: "blackout" });
            say("Blackout");
          }}
        >
          Blackout
        </button>
        <button
          type="button"
          className={small}
          disabled={!combat?.combatants.length}
          onClick={() => {
            if (!combat) return;
            last.current = null;
            tv.show(tvInitiative(combat, { hideFoeNames: hideFoes }));
            say("Initiative");
          }}
        >
          Initiative
        </button>
      </div>
      {combat && (
        <label className="flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={hideFoes} onChange={(e) => setHideFoes(e.target.checked)} />
          Hide enemy names on the TV
        </label>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!t.trim()) return;
          showMood({ mode: "title", title: t.trim(), subtitle: sub.trim() || undefined });
          say("Title card");
        }}
      >
        <input className={input} aria-label="Title card text" placeholder="Title card (session or place name)" value={t} onChange={(e) => setT(e.target.value)} />
        <input className={input} aria-label="Title card subtitle" placeholder="Subtitle (optional)" value={sub} onChange={(e) => setSub(e.target.value)} />
        <button type="submit" className={small}>
          Show title card
        </button>
      </form>
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((img) => (
            <button
              key={img.src}
              type="button"
              className={small}
              onClick={() => {
                showMood({ mode: "image", src: img.src, caption: img.name });
                say(img.name);
              }}
            >
              Show {img.name}
            </button>
          ))}
        </div>
      )}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-xs font-semibold text-muted">Atmosphere on title cards and pictures</legend>
        <div role="group" aria-label="Weather on the TV" className="flex flex-wrap gap-1">
          {[{ key: "" as const, label: "Clear" }, ...WEATHERS].map((w) => (
            <button
              key={w.key || "clear"}
              type="button"
              aria-pressed={weather === w.key}
              onClick={() => changeMood(w.key, pan)}
              className={`min-h-9 rounded-md px-2.5 text-xs ${weather === w.key ? "bg-accent-soft font-semibold text-text" : "text-muted hover:bg-surface-2"}`}
            >
              {w.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={pan} onChange={(e) => changeMood(weather, e.target.checked)} />
          Slowly pan across pictures
        </label>
      </fieldset>
      <p role="status" className="min-h-4 text-xs text-muted">
        {shown && `On the TV: ${shown}`}
      </p>
    </section>
  );
}

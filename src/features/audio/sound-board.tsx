"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { audioSource, MOOD_EVENT, moodForScene, moodPresets, SOURCE_LABEL, type AudioSource, type MoodRow } from "./links";

type Playing = { id: string; name: string; mood: string; src: AudioSource };

const FADE_MS = 1500;

/** Ramps an audio element's volume; resolves when done. */
function fade(el: HTMLAudioElement, to: number, ms = FADE_MS) {
  return new Promise<void>((done) => {
    const from = el.volume;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}

/**
 * Mood presets and a simple player (T-09.04.02, T-09.04.03). Files loop and crossfade;
 * YouTube and Spotify play in their own embed. Listens for `requestMood()` from the cockpit.
 */
export function SoundBoard({ sounds, moods, compact = false }: { sounds: MoodRow[]; moods: string[]; compact?: boolean }) {
  const presets = moodPresets(sounds, moods);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [volume, setVolume] = useState(0.7);
  const [scene, setScene] = useState("");
  const decks = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const live = useRef(0);
  const [localName, setLocalName] = useState("");

  const play = useCallback(
    async (p: Playing) => {
      setPlaying(p);
      const [a, b] = decks.current;
      if (!a || !b) return;
      const cur = live.current === 0 ? a : b;
      const next = live.current === 0 ? b : a;
      const file = p.src.kind === "file" || (p.src.kind === "tabletopaudio" && p.src.file) ? (p.src as { file: string }).file : null;
      if (!file) {
        if (!cur.paused) await fade(cur, 0, 600);
        cur.pause();
        return;
      }
      next.src = file;
      next.loop = true;
      next.volume = 0;
      try {
        await next.play();
      } catch {
        /* autoplay blocked until the DM taps; the controls still work */
      }
      live.current = live.current === 0 ? 1 : 0;
      await Promise.all([fade(next, volume), cur.paused ? Promise.resolve() : fade(cur, 0)]);
      cur.pause();
    },
    [volume],
  );

  const playMood = useCallback(
    (mood: string) => {
      const list = presets.find((p) => p.mood === mood)?.sounds ?? [];
      if (!list.length) return;
      const pick = list.length === 1 ? list[0] : list[Math.floor(Math.random() * list.length)];
      void play({ id: pick.id, name: pick.name, mood, src: audioSource(pick.fields.url)! });
    },
    [presets, play],
  );

  const stop = async () => {
    const [a, b] = decks.current;
    await Promise.all([a, b].map((d) => (d && !d.paused ? fade(d, 0, 600).then(() => d.pause()) : Promise.resolve())));
    setPlaying(null);
  };

  useEffect(() => {
    const on = (e: Event) => playMood((e as CustomEvent<{ mood: string }>).detail.mood);
    window.addEventListener(MOOD_EVENT, on);
    return () => window.removeEventListener(MOOD_EVENT, on);
  }, [playMood]);

  useEffect(() => {
    const d = decks.current[live.current];
    if (d && !d.paused) d.volume = volume;
  }, [volume]);

  const suggested = scene.trim() ? moodForScene(scene, moods) : null;
  const embed = playing && (playing.src.kind === "youtube" || playing.src.kind === "spotify") ? playing.src.embed : null;
  const external = playing && (playing.src.kind === "link" || (playing.src.kind === "tabletopaudio" && !playing.src.file)) ? playing.src.url : null;

  return (
    <div className="flex flex-col gap-3">
      <audio ref={(el) => void (decks.current[0] = el)} preload="none" />
      <audio ref={(el) => void (decks.current[1] = el)} preload="none" />

      <div role="group" aria-label="Mood presets" className={`grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"}`}>
        {presets.map((p) => {
          const on = playing?.mood === p.mood;
          return (
            <button
              key={p.mood}
              type="button"
              disabled={!p.sounds.length}
              onClick={() => playMood(p.mood)}
              aria-pressed={on}
              className={`flex min-h-14 flex-col items-start justify-center rounded-md border px-3 py-2 text-left transition disabled:opacity-50 ${on ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2"}`}
            >
              <span className="text-sm font-medium capitalize">{p.mood}</span>
              <span className="text-xs text-muted">{p.sounds.length ? `${p.sounds.length} linked` : "nothing linked"}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            {playing ? (
              <>
                <span className="text-muted">Now playing · </span>
                <span className="font-medium">{playing.name}</span> <span className="text-xs text-muted">({SOURCE_LABEL[playing.src.kind]})</span>
              </>
            ) : (
              <span className="text-muted">Silence. Tap a mood.</span>
            )}
          </p>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-muted">
              Volume
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-24 accent-[var(--accent)]" />
            </label>
            <button type="button" className={`${buttonQuiet} min-h-9 px-3`} onClick={stop} disabled={!playing}>
              Stop
            </button>
          </div>
        </div>
        {embed && (
          <iframe
            key={embed}
            src={embed}
            title={`${playing!.name} player`}
            allow="autoplay; encrypted-media"
            className={`w-full rounded-md border-0 ${playing!.src.kind === "spotify" ? "h-20" : "aspect-video max-h-48"}`}
          />
        )}
        {external && (
          <a href={external} target="_blank" rel="noreferrer" className="text-sm text-accent underline">
            Open {playing!.name} in a new tab
          </a>
        )}
        {!compact && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-muted">
            Local file (this session only):
            <input
              type="file"
              accept="audio/*"
              className="text-sm"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setLocalName(f.name);
                void play({ id: "local", name: f.name, mood: "local", src: { kind: "file", url: f.name, file: URL.createObjectURL(f) } });
              }}
            />
            {localName && <span className="text-xs">{localName}</span>}
          </label>
        )}
      </div>

      {!compact && (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Scene check: paste a scene to get its mood
            <input
              value={scene}
              onChange={(e) => setScene(e.target.value)}
              placeholder="Ambush at the bridge #combat"
              className="min-h-11 w-full rounded-md border border-border bg-surface px-3 text-base"
            />
          </label>
          {scene.trim() && (
            <p className="text-sm">
              {suggested ? (
                <>
                  Mood: <span className="font-medium capitalize">{suggested}</span>{" "}
                  <button type="button" className="text-accent underline" onClick={() => playMood(suggested)}>
                    Play it
                  </button>
                </>
              ) : (
                <span className="text-muted">No mood found. Add a tag like #tavern to the scene.</span>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

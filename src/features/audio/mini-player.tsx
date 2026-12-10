"use client";

// Guided Run's music corner (Carter's note on #464): the block's mood is picked in Prep and starts
// on its own; a small player keeps play/pause, previous, next and loop in reach without a tab.

import { useEffect, useRef, useState } from "react";
import { audioSource, MOOD_EVENT, moodPresets, type AudioSource, type MoodRow } from "./links";

type Track = { id: string; name: string; src: AudioSource };

const fileOf = (src: AudioSource) => (src.kind === "file" || (src.kind === "tabletopaudio" && src.file) ? (src as { file: string }).file : null);

/** The tracks linked to each mood, in order, skipping links that can't be read. */
export function moodTracks(sounds: MoodRow[], moods: string[]): Record<string, Track[]> {
  const out: Record<string, Track[]> = {};
  for (const p of moodPresets(sounds, moods)) {
    const list = p.sounds.flatMap((r) => {
      const src = audioSource(r.fields.url);
      return src ? [{ id: r.id, name: r.name, src }] : [];
    });
    if (list.length) out[p.mood] = list;
  }
  return out;
}

export function MiniPlayer({ sounds, moods, mood }: { sounds: MoodRow[]; moods: string[]; /** The open block's mood: switching blocks switches the music. */ mood?: string }) {
  const tracks = moodTracks(sounds, moods);
  // Your moods first, then any other groups, like untagged sounds under "other" (Codex on #527).
  const withSound = [...moods, ...Object.keys(tracks).filter((m) => !moods.includes(m))].filter((m) => tracks[m]);
  const [at, setAt] = useState<{ mood: string; i: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(false);
  const el = useRef<HTMLAudioElement>(null);
  const list = at ? (tracks[at.mood] ?? []) : [];
  const track = at ? list[at.i % Math.max(1, list.length)] : undefined;
  const file = track ? fileOf(track.src) : null;

  const start = (m: string, i = 0) => {
    setAt({ mood: m, i });
    setPlaying(true);
  };

  // The block's mood starts on its own; combat (requestMood) switches it too.
  const tracksKey = Object.keys(tracks).join("|");
  useEffect(() => {
    if (!mood || !tracksKey.split("|").includes(mood)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the open block's mood
    setAt({ mood, i: 0 });
    setPlaying(true);
  }, [mood, tracksKey]);
  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent<{ mood: string }>).detail.mood;
      if (!tracksKey.split("|").includes(m)) return;
      setAt({ mood: m, i: 0 });
      setPlaying(true);
    };
    window.addEventListener(MOOD_EVENT, on);
    return () => window.removeEventListener(MOOD_EVENT, on);
  }, [tracksKey]);

  useEffect(() => {
    const a = el.current;
    if (!a || !file) return;
    if (playing) {
      a.play().then(
        () => setBlocked(false),
        // Browsers hold sound until the first click on the page: show a play prompt.
        () => {
          setBlocked(true);
          setPlaying(false);
        },
      );
    } else a.pause();
  }, [playing, file]);

  const step = (d: 1 | -1) => at && list.length && setAt({ mood: at.mood, i: (at.i + d + list.length) % list.length });
  const btn = "grid size-8 place-items-center rounded-md border border-border bg-surface text-text hover:border-accent disabled:opacity-40";

  if (!withSound.length) {
    return (
      <section aria-label="Music" className="rounded-lg border border-border bg-bg p-2.5 text-xs text-muted">
        <p className="font-semibold text-text">Music</p>
        <p>
          Link tracks to moods in{" "}
          <a href="/worlds" className="text-accent underline">
            your world&apos;s sounds
          </a>{" "}
          and each block&apos;s mood plays here.
        </p>
      </section>
    );
  }
  return (
    <section aria-label="Music" className="flex flex-col gap-2 rounded-lg border border-border bg-bg p-2.5">
      {file && <audio ref={el} src={file} loop={loop} muted={muted} onEnded={() => !loop && (list.length > 1 ? step(1) : setPlaying(false))} />}
      <div className="flex items-center gap-2">
        <span aria-hidden className="text-lg">♪</span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold" aria-live="polite">
            {track ? track.name : "Silence"}
          </span>
          <label className="flex items-center gap-1 text-xs text-muted">
            <span className="sr-only">Mood</span>
            <select
              value={at?.mood ?? ""}
              onChange={(e) => (e.target.value ? start(e.target.value) : (setAt(null), setPlaying(false)))}
              className="min-w-0 rounded bg-transparent capitalize hover:text-text"
            >
              <option value="">No music</option>
              {withSound.map((m) => (
                <option key={m} value={m}>
                  {m}
                  {m === mood ? " (this block)" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {track && !file && (track.src.kind === "youtube" || track.src.kind === "spotify") && (
        <iframe key={track.src.embed} src={track.src.embed} title={`${track.name} player`} allow="autoplay; encrypted-media" className="h-20 w-full rounded border-0" />
      )}
      {track && !file && (track.src.kind === "link" || track.src.kind === "tabletopaudio") && (
        <a href={track.src.url} target="_blank" rel="noreferrer" className="text-xs text-accent underline">
          Open {track.name}
        </a>
      )}
      <div className="flex items-center justify-between gap-1">
        <button type="button" className={btn} aria-label="Previous track" title="Previous" disabled={list.length < 2} onClick={() => step(-1)}>
          ⏮
        </button>
        <button
          type="button"
          className={`${btn} ${playing ? "" : "border-accent bg-accent text-accent-text"}`}
          aria-label={playing ? "Pause" : "Play"}
          title={playing ? "Pause" : "Play"}
          disabled={!file && !!track}
          onClick={() => (at ? setPlaying(!playing) : start(mood && tracks[mood] ? mood : withSound[0]))}
        >
          {playing ? "⏸" : "▶"}
        </button>
        <button type="button" className={btn} aria-label="Next track" title="Next" disabled={list.length < 2} onClick={() => step(1)}>
          ⏭
        </button>
        <button type="button" className={`${btn} ${loop ? "border-accent text-accent" : ""}`} aria-pressed={loop} aria-label="Loop this track" title={loop ? "Looping this track" : "Plays the next track when this one ends"} onClick={() => setLoop(!loop)}>
          ⟳
        </button>
        <button type="button" className={`${btn} ${muted ? "border-accent text-accent" : ""}`} aria-pressed={muted} aria-label="Mute" title={!file && track ? "Use the player's own volume for this link" : muted ? "Unmute" : "Mute"} disabled={!!track && !file} onClick={() => setMuted(!muted)}>
          {muted ? "🔇" : "🔈"}
        </button>
      </div>
      {blocked && <p className="text-xs text-muted">Press play to start the music (the browser waits for a click).</p>}
    </section>
  );
}

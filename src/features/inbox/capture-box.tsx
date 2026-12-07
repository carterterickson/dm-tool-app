"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { button, buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import { liveAssetsApi } from "@/features/assets/live-api";
import { captureIdea } from "@/features/lore/actions";
import { SOURCES } from "@/features/lore/intake";
import { LORE_TYPES } from "@/features/lore/registry";
import { addPhotoIdea } from "./actions";
import { guessKind, kindPhrase } from "./guess";

type Mode = "type" | "voice" | "photo";
const MODES: { key: Mode; label: string }[] = [
  { key: "type", label: "Type" },
  { key: "voice", label: "Voice note" },
  { key: "photo", label: "Photo of notes" },
];

// The Web Speech API isn't in TypeScript's DOM types yet; this is the part we use.
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type RecognitionCtor = new () => Recognition;
const speechCtor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/**
 * One Inbox, three ways in (Stage 9, flows workshop Q25): type it, say it, or snap a photo of
 * paper notes. Voice uses the browser's own speech-to-text (free, nothing is uploaded).
 */
export function CaptureBox({ worldId, preview = false }: { worldId: string; preview?: boolean }) {
  const [mode, setMode] = useState<Mode>("type");
  const [text, setText] = useState("");
  const [failed, setFailed] = useState("");
  const guess = text.trim().length > 8 ? guessKind(text) : null;
  // Clear the box only once the idea is saved, and only if nothing new was typed meanwhile.
  const save = async (form: FormData) => {
    const sent = String(form.get("text") ?? "");
    setFailed("");
    try {
      await captureIdea(form);
      setText((cur) => (cur === sent ? "" : cur));
    } catch {
      setFailed("Couldn't save that idea. It's still in the box; try again.");
    }
  };
  return (
    <section className="flex flex-col gap-3" aria-labelledby="capture-h">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 id="capture-h" className="text-2xl font-semibold tracking-tight">
          Inbox
        </h1>
        <p className="text-sm text-muted">Get it down now. Sort it when you have a minute.</p>
      </div>
      <div role="radiogroup" aria-label="How to add it" className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-2 p-1">
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={mode === m.key}
            onClick={() => setMode(m.key)}
            className={`min-h-11 rounded-md px-2 text-sm font-semibold sm:min-h-9 ${mode === m.key ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      {mode === "photo" ? (
        <PhotoCapture worldId={worldId} preview={preview} />
      ) : (
        <form action={preview ? undefined : save} onSubmit={preview ? (e) => e.preventDefault() : undefined} className="flex flex-col gap-2">
          <input type="hidden" name="worldId" value={worldId} />
          {mode === "voice" && <Dictation onText={(t) => setText((cur) => (cur.trim() ? `${cur.trimEnd()} ${t}` : t))} />}
          <label htmlFor="capture" className="sr-only">
            Your idea
          </label>
          <textarea
            id="capture"
            name="text"
            required
            rows={mode === "voice" ? 4 : 5}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={mode === "voice" ? "Your words show up here as you talk. Fix anything before you save." : "An NPC, a twist, a line of dialogue… First line becomes the title."}
            className={textarea}
          />
          <p className="min-h-5 text-xs text-muted" aria-live="polite" data-testid="capture-guess">
            {failed || (guess ? `Looks like ${kindPhrase(guess.label)}. You can file it in one tap from the list.` : "")}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <label className="sr-only" htmlFor="capture-source">
              Where it came from
            </label>
            <select id="capture-source" name="source" defaultValue="mine" className={`${select} sm:w-auto`}>
              {SOURCES.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="capture-type">
              Save as
            </label>
            <select id="capture-type" name="type" className={`${select} sm:w-auto`}>
              <option value="inbox">Sort later</option>
              {LORE_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="capture-from">
              Which player
            </label>
            <input id="capture-from" name="from" maxLength={80} placeholder="Which player? (optional)" className={`${input} col-span-2 sm:w-auto sm:flex-1`} />
          </div>
          <button className={`${button} self-stretch sm:self-start`}>Save to Inbox</button>
        </form>
      )}
    </section>
  );
}

function Dictation({ onText }: { onText: (t: string) => void }) {
  const [state, setState] = useState<"idle" | "listening" | "unsupported" | "error">("idle");
  const [why, setWhy] = useState("");
  const rec = useRef<Recognition | null>(null);
  useEffect(() => {
    if (!speechCtor()) setState("unsupported"); // eslint-disable-line react-hooks/set-state-in-effect -- browser check after mount
    return () => rec.current?.stop();
  }, []);
  const start = () => {
    const Ctor = speechCtor();
    if (!Ctor) return setState("unsupported");
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim());
    };
    r.onend = () => setState((s) => (s === "listening" ? "idle" : s));
    r.onerror = (e) => {
      setWhy(e.error === "not-allowed" ? "The microphone is blocked. Allow it in the browser's site settings." : "Listening stopped. Tap to try again.");
      setState("error");
    };
    rec.current = r;
    setWhy("");
    setState("listening");
    r.start();
  };
  const stop = () => {
    rec.current?.stop();
    setState("idle");
  };
  if (state === "unsupported")
    return <p className="rounded-md border border-border bg-surface-2 px-3 py-2 text-sm text-muted">This browser can&apos;t listen. On a phone, tap the microphone on your keyboard and talk into the box below.</p>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={state === "listening" ? stop : start}
        aria-pressed={state === "listening"}
        className={`${state === "listening" ? button : buttonQuiet} gap-2`}
      >
        <span aria-hidden className={`size-2.5 rounded-full ${state === "listening" ? "animate-pulse bg-accent-text" : "bg-bad"}`} />
        {state === "listening" ? "Stop listening" : "Start talking"}
      </button>
      <span className="text-sm text-muted" aria-live="polite">
        {state === "listening" ? "Listening… pause between ideas." : why || "Free and private: your browser turns speech into text."}
      </span>
    </div>
  );
}

function PhotoCapture({ worldId, preview }: { worldId: string; preview: boolean }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  const url = useObjectUrl(file);
  const save = () =>
    start(async () => {
      if (!file) return;
      try {
        if (!preview) {
          setStatus("Uploading…");
          const asset = await liveAssetsApi.upload({ worldId, file, asMap: false });
          await addPhotoIdea({ worldId, assetId: asset.id, caption });
        }
        setStatus("Saved to the Inbox.");
        setFile(null);
        setCaption("");
        router.refresh();
      } catch (e) {
        setStatus(e instanceof Error ? e.message : "Couldn't save the photo.");
      }
    });
  return (
    <div className="flex flex-col gap-2">
      <label className={`${buttonQuiet} cursor-pointer gap-2 self-stretch sm:self-start`}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
        {file ? "Pick a different photo" : "Take or pick a photo"}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="Photo of notes"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setStatus("");
          }}
        />
      </label>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- a local preview of the picked file
        <img src={url} alt="The photo you picked" className="max-h-64 w-full rounded-md border border-border object-contain sm:w-auto sm:self-start" />
      )}
      <label htmlFor="photo-caption" className="sr-only">
        Note about the photo
      </label>
      <input id="photo-caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={400} placeholder="A word about it (optional)" className={input} />
      <button type="button" disabled={!file || pending} onClick={save} className={`${button} self-stretch sm:self-start`}>
        {pending ? "Saving…" : "Save photo to Inbox"}
      </button>
      <p className="text-xs text-muted" role="status">
        {status || "The photo goes in Assets under Inbox photos. Read it later, or let the AI copy out each idea."}
      </p>
    </div>
  );
}

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null); // eslint-disable-line react-hooks/set-state-in-effect -- object URLs need cleanup
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

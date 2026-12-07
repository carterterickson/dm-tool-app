"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { clock, recState, stopRecording, subscribe } from "./recorder";
import { clearRecording, listParts, listTexts, putText, type Part } from "./recording-store";

/** Turns 16 kHz mono audio into text. The real one runs Whisper in a worker; previews pass a fake. */
export type Engine = (audio: Float32Array, onModel: (pct: number) => void) => Promise<string>;

let worker: Worker | null = null;
let seq = 0;
export const whisperEngine: Engine = (audio, onModel) => {
  worker ??= new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const w = worker!;
    const on = (e: MessageEvent) => {
      const m = e.data;
      if ("progress" in m) return onModel(m.progress);
      if (m.id !== id) return;
      w.removeEventListener("message", on);
      if (m.error) reject(new Error(m.error));
      else resolve(m.text ?? "");
    };
    w.addEventListener("message", on);
    w.postMessage({ id, audio }, [audio.buffer]);
  });
};

async function decode(blob: Blob): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, 1, 16_000);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  return buf.getChannelData(0).slice();
}

type Status = { kind: "idle" } | { kind: "model"; pct: number } | { kind: "working"; n: number; of: number; leftMs: number | null } | { kind: "done" } | { kind: "error"; msg: string };

/**
 * Step 1 of the After flow: the laptop's recording of tonight, if there is one. Stop it,
 * transcribe it part by part on this laptop (free, nothing uploaded), download or delete it.
 */
export function Transcriber({ sessionId, onText, engine = whisperEngine }: { sessionId: string; onText: (t: string) => void; engine?: Engine }) {
  const rec = useSyncExternalStore(subscribe, recState, recState);
  const live = rec.on && rec.sessionId === sessionId;
  const [parts, setParts] = useState<Part[] | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [now, setNow] = useState(0);
  const stop = useRef(false);

  const load = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([listParts(sessionId), listTexts(sessionId)]);
      setParts(p);
      setDone(new Set(t.map((x) => x.n)));
    } catch {
      setParts([]);
    }
  }, [sessionId]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load, rec.parts]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [live]);

  const total = (parts ?? []).reduce((a, p) => a + p.ms, 0);

  async function transcribe() {
    if (!parts?.length) return;
    stop.current = false;
    const todo = parts.filter((p) => !done.has(p.n));
    let spent = 0;
    let heard = 0;
    try {
      for (const [i, p] of todo.entries()) {
        if (stop.current) return setStatus({ kind: "idle" });
        const left = heard ? ((spent / heard) * todo.slice(i).reduce((a, x) => a + x.ms, 0)) : null;
        setStatus({ kind: "working", n: parts.length - todo.length + i + 1, of: parts.length, leftMs: left });
        const t0 = performance.now();
        const audio = await decode(p.blob);
        const text = await engine(audio, (pct) => setStatus({ kind: "model", pct }));
        spent += performance.now() - t0;
        heard += p.ms;
        await putText({ sessionId, n: p.n, text });
        setDone((d) => new Set(d).add(p.n));
      }
      const all = await listTexts(sessionId);
      onText(all.map((t) => t.text).join("\n\n"));
      setStatus({ kind: "done" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setStatus({ kind: "error", msg: /fetch|network/i.test(msg) ? "couldn't download the speech model. Check the internet connection" : msg || "something went wrong" });
    }
  }

  async function download() {
    if (!parts?.length) return;
    for (const p of parts) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(p.blob);
      a.download = `session-recording-part-${p.n + 1}.${p.blob.type.includes("mp4") ? "m4a" : p.blob.type.includes("ogg") ? "ogg" : "webm"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  }

  const box = "flex flex-col gap-3 rounded-lg border border-border bg-surface p-4";
  if (parts === null) return null;

  if (live)
    return (
      <div className={`${box} border-bad/60`} role="status">
        <p className="flex items-center gap-2 font-semibold">
          <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-bad" />
          Still recording · {clock((now || rec.startedAt) - rec.startedAt)}
        </p>
        <button type="button" className={`${button} self-start`} onClick={() => void stopRecording().then(load)}>
          Stop recording
        </button>
      </div>
    );

  if (!parts.length)
    return (
      <div className={box}>
        <p className="text-sm text-muted">No recording of this session on this laptop. Start one with Record in Run next time, or paste a transcript below.</p>
      </div>
    );

  const allDone = parts.every((p) => done.has(p.n));
  return (
    <section className={box} aria-labelledby="after-rec-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="after-rec-h" className="font-semibold">Recording on this laptop</h3>
        <span className="text-sm text-muted tabular-nums">
          {clock(total)} · {parts.length} {parts.length === 1 ? "part" : "parts"} · {Math.max(1, Math.round(parts.reduce((a, p) => a + p.blob.size, 0) / 1e6))} MB
        </span>
      </div>
      <p className="text-sm text-muted">Turned into text right here, free. Nothing is uploaded. Keep this tab open while it works; it picks up where it left off if you close it.</p>
      {status.kind === "model" && <p role="status" className="text-sm">Getting the speech model ready (first time only)… {Math.round(status.pct)}%</p>}
      {status.kind === "working" && (
        <div role="status" className="flex flex-col gap-1 text-sm">
          <span>
            Part {status.n} of {status.of}
            {status.leftMs !== null && ` · about ${Math.max(1, Math.round(status.leftMs / 60000))} min left`}
          </span>
          <progress className="h-2 w-full accent-[var(--accent)]" max={status.of} value={status.n - 1} />
        </div>
      )}
      {status.kind === "done" && <p role="status" className="text-sm font-medium text-accent">Transcript ready. It&apos;s in the box below.</p>}
      {status.kind === "error" && (
        <p role="alert" className="text-sm text-bad">
          Transcription stopped: {status.msg}. Try again, or download the audio and use a phone app.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {status.kind === "working" || status.kind === "model" ? (
          <button type="button" className={buttonQuiet} onClick={() => (stop.current = true)}>
            Pause
          </button>
        ) : (
          <button type="button" className={button} onClick={transcribe}>
            {allDone ? "Use the transcript again" : done.size ? "Keep transcribing" : "Transcribe on this laptop"}
          </button>
        )}
        <button type="button" className={buttonQuiet} onClick={download}>
          Download audio
        </button>
        <button
          type="button"
          className={buttonQuiet}
          onClick={async () => {
            if (!window.confirm("Delete tonight's recording from this laptop? The transcript box keeps any text already in it.")) return;
            await clearRecording(sessionId);
            await load();
          }}
        >
          Delete recording
        </button>
      </div>
    </section>
  );
}

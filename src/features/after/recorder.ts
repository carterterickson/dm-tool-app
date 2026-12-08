"use client";

// One background recorder for the whole tab, so it keeps going while the DM moves between pages.
// Audio is cut into parts of PART_MS; each part is a standalone file saved to IndexedDB at once.
import { listParts, putPart } from "./recording-store";

export const PART_MS = 10 * 60 * 1000;
const BITRATE = 32_000; // speech-quality Opus: about 14 MB an hour

export type RecState = { sessionId: string | null; on: boolean; startedAt: number; parts: number; error: string | null; saving?: boolean };

let state: RecState = { sessionId: null, on: false, startedAt: 0, parts: 0, error: null };
/** The last part's save to IndexedDB; Stop waits for it, so leaving the page can't lose that part. */
let lastSave: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
let stream: MediaStream | null = null;
let rec: MediaRecorder | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let wake: { release: () => Promise<void> } | null = null;
let next = 0;

function set(patch: Partial<RecState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export const recState = () => state;
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

function mime() {
  for (const m of ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"]) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return "";
}

/** Record one part; when it ends (time up or stop), save it and start the next if still on. */
function startPart(sessionId: string) {
  if (!stream) return;
  const type = mime();
  const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: BITRATE });
  const chunks: Blob[] = [];
  const began = Date.now();
  const n = next++;
  r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  r.onstop = () => {
    const ms = Date.now() - began;
    if (state.on && state.sessionId === sessionId) startPart(sessionId);
    lastSave = (async () => {
      if (!chunks.length) return;
      try {
        await putPart({ sessionId, n, blob: new Blob(chunks, { type: r.mimeType || type }), startedAt: new Date(began).toISOString(), ms });
        set({ parts: state.parts + 1 });
      } catch {
        set({ error: "This browser ran out of room to keep the recording." });
      }
    })();
  };
  r.start();
  rec = r;
  timer = setTimeout(() => r.state !== "inactive" && r.stop(), PART_MS);
}

export async function startRecording(sessionId: string) {
  if (state.on) return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch {
    set({ error: "The browser didn't allow the microphone. Allow it in the address bar and try again." });
    return;
  }
  const have = await listParts(sessionId).catch(() => []);
  next = have.length ? have[have.length - 1].n + 1 : 0;
  set({ sessionId, on: true, startedAt: Date.now(), parts: have.length, error: null });
  try {
    wake = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
  } catch {}
  startPart(sessionId);
}

export async function stopRecording() {
  if (!state.on) return;
  set({ on: false, saving: true });
  if (timer) clearTimeout(timer);
  const r = rec;
  rec = null;
  // Wait until the last part is really in IndexedDB (not just stopped) before saying it's done.
  if (r && r.state !== "inactive") await new Promise<void>((res) => {
    r.addEventListener("stop", () => res(), { once: true });
    r.stop();
  });
  await lastSave;
  set({ saving: false });
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  await wake?.release().catch(() => {});
  wake = null;
}

/** "1:05:09" */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (state.on || state.saving) e.preventDefault();
  });
}

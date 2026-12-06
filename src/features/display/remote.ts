"use client";

// A TV on another device (F-08.05, ADR 0008 addendum). The TV shows a short pairing code; the DM
// types it once and every TV message is mirrored over a Supabase Realtime broadcast channel named
// after the code. Broadcast is free-tier friendly (no database writes) and only ever carries the
// player-safe messages the same-browser TV already gets. Map frames are shrunk to 1600 px and sent
// in chunks because a broadcast message tops out around 256 KB.

import type { DisplayMessage } from "./protocol";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_KEY = "dm-tool-tv-code";
const CHUNK = 120_000;
const REMOTE_FRAME_PX = 1600;

export function newPairCode(rand: (n: number) => number = (n) => Math.floor(Math.random() * n)): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[rand(ALPHABET.length)];
  return s;
}

/** "abc-123 " → "ABC123"; null when it is not a code. */
export function readPairCode(raw: string): string | null {
  const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 6 && [...c].every((ch) => ALPHABET.includes(ch)) ? c : null;
}

export const showCode = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;

/** What travels on the wire: frames become chunked base64 text. */
export type WireMessage =
  | Exclude<DisplayMessage, { type: "frame" }>
  | { type: "frame-part"; mapId: string; frame: number; width: number; height: number; mime: string; i: number; n: number; data: string };

export type Wire = { post: (m: WireMessage) => void; close: () => void };

/**
 * Opens the wire for a code. Real devices use Supabase Realtime; /dev previews and tests use a
 * BroadcastChannel stand-in so the chunking and pairing run without a network.
 */
export function openWire(code: string, onMessage: (m: WireMessage) => void, kind: "realtime" | "local" = "realtime"): Wire {
  const name = `dm-tv-${code}`;
  if (kind === "local") {
    const ch = new BroadcastChannel(`wire:${name}`);
    ch.onmessage = (e: MessageEvent<WireMessage>) => onMessage(e.data);
    return { post: (m) => ch.postMessage(m), close: () => ch.close() };
  }
  // Loaded on demand so the codec above stays importable without Supabase settings (unit tests).
  const queue: WireMessage[] = [];
  let send: ((m: WireMessage) => void) | null = null;
  let stop: (() => void) | null = null;
  let closed = false;
  void import("@/lib/supabase/browser").then(({ browserClient }) => {
    if (closed) return;
    const sb = browserClient();
    const ch = sb.channel(name, { config: { broadcast: { self: false, ack: false } } });
    ch.on("broadcast", { event: "tv" }, ({ payload }) => onMessage(payload as WireMessage));
    stop = () => void sb.removeChannel(ch);
    ch.subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      send = (m) => void ch.send({ type: "broadcast", event: "tv", payload: m });
      for (const m of queue.splice(0)) send(m);
    });
  });
  return {
    post: (m) => {
      if (send) return send(m);
      queue.push(m);
      if (queue.length > 60) queue.splice(0, queue.length - 60);
    },
    close: () => {
      closed = true;
      stop?.();
    },
  };
}

/** Which wire this page should use: the local stand-in on /dev previews or with ?wire=local. */
export function wireKind(): "realtime" | "local" {
  if (typeof window === "undefined") return "realtime";
  return location.pathname.startsWith("/dev/") || new URLSearchParams(location.search).get("wire") === "local" ? "local" : "realtime";
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Shrinks a frame for the network, then splits it into chunks. */
export async function frameParts(f: Extract<DisplayMessage, { type: "frame" }>): Promise<WireMessage[]> {
  let blob = f.blob;
  const scale = Math.min(1, REMOTE_FRAME_PX / Math.max(f.width, f.height));
  if (scale < 1 && typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(blob);
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("frame"))), "image/webp", 0.72));
    } catch {
      // Keep the original frame.
    }
  }
  const data = await toBase64(blob);
  const n = Math.max(1, Math.ceil(data.length / CHUNK));
  return Array.from({ length: n }, (_, i) => ({
    type: "frame-part" as const,
    mapId: f.mapId,
    frame: f.frame,
    width: f.width,
    height: f.height,
    mime: blob.type || "image/webp",
    i,
    n,
    data: data.slice(i * CHUNK, (i + 1) * CHUNK),
  }));
}

/** TV side: collects chunks and hands back whole frames. */
export function frameAssembler(onFrame: (f: Extract<DisplayMessage, { type: "frame" }>) => void) {
  const parts = new Map<string, string[]>();
  return (m: Extract<WireMessage, { type: "frame-part" }>) => {
    const key = `${m.mapId}:${m.frame}`;
    const got = parts.get(key) ?? new Array<string>(m.n);
    got[m.i] = m.data;
    parts.set(key, got);
    if (got.filter((x) => x !== undefined).length < m.n) return;
    parts.delete(key);
    // Older half-received frames are stale now.
    for (const k of parts.keys()) if (k.startsWith(`${m.mapId}:`)) parts.delete(k);
    onFrame({ type: "frame", mapId: m.mapId, frame: m.frame, width: m.width, height: m.height, blob: fromBase64(got.join(""), m.mime) });
  };
}

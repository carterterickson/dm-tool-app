"use client";

// DM side of the TV link (F-08.05). The TV is a second window of the same browser: a tab cast
// to a Chromecast/AirPlay TV, or a window dragged to an HDMI screen. BroadcastChannel carries
// messages between them in a few milliseconds with no server and no cost. ADR 0008.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHANNEL, type DisplayMessage, type DisplayScene } from "./protocol";
import { CODE_KEY, frameParts, openWire, wireKind, type Wire } from "./remote";

const CODE_EVENT = "dm-tool-tv-code";

/** The paired TV code saved in this browser (another device), or null. */
export function pairedCode(): string | null {
  try {
    return localStorage.getItem(CODE_KEY);
  } catch {
    return null;
  }
}

export function setPairedCode(code: string | null) {
  try {
    if (code) localStorage.setItem(CODE_KEY, code);
    else localStorage.removeItem(CODE_KEY);
  } catch {
    // Private mode: pairing lasts for this page only.
  }
  window.dispatchEvent(new CustomEvent(CODE_EVENT, { detail: code }));
}

type Frame = Extract<DisplayMessage, { type: "frame" }>;

export type DisplaySender = {
  show: (scene: DisplayScene) => void;
  frame: (f: Omit<Frame, "type">) => void;
  ping: (x: number, y: number) => void;
  openTv: () => void;
  /** Inches the TV shows when it's at 1 cell = 1 inch; null otherwise (#434). */
  tvSize: { w: number; h: number } | null;
};

export function useDisplaySender(): DisplaySender {
  const ch = useRef<BroadcastChannel | null>(null);
  const last = useRef<{ scene?: Extract<DisplayMessage, { type: "scene" }>; frame?: Frame }>({});

  const wire = useRef<Wire | null>(null);
  const sendFrame = useRef<(f: Frame) => void>(() => {});
  const [tvSize, setTvSize] = useState<{ w: number; h: number } | null>(null);
  const onHello = useRef((m: Extract<DisplayMessage, { type: "hello" | "size" }>) => setTvSize((cur) => {
    const n = m.trueSize ?? null;
    return cur?.w === n?.w && cur?.h === n?.h ? cur : n;
  }));

  // Mirror everything to a TV on another device when one is paired.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: Frame | null = null;
    let busy = false;
    const open = (code: string | null) => {
      wire.current?.close();
      wire.current = null;
      if (!code) return;
      const w = openWire(
        code,
        (m) => {
          if (m.type === "size") return onHello.current(m);
          if (m.type !== "hello") return;
          onHello.current(m);
          if (last.current.frame) sendFrame.current(last.current.frame);
          if (last.current.scene) w.post(last.current.scene);
        },
        wireKind(),
      );
      wire.current = w;
      w.post({ type: "ask" });
      if (last.current.frame) sendFrame.current(last.current.frame);
      if (last.current.scene) w.post(last.current.scene);
    };
    // Frames go out at most twice a second, always the latest one.
    const flush = async () => {
      timer = undefined;
      if (busy || !pending || !wire.current) return;
      const f = pending;
      pending = null;
      busy = true;
      try {
        for (const part of await frameParts(f)) wire.current?.post(part);
      } finally {
        busy = false;
        if (pending) timer = setTimeout(flush, 500);
      }
    };
    sendFrame.current = (f) => {
      pending = f;
      timer ??= setTimeout(flush, busy ? 500 : 0);
    };
    open(pairedCode());
    const onCode = (e: Event) => open((e as CustomEvent<string | null>).detail);
    const onStorage = (e: StorageEvent) => e.key === CODE_KEY && open(e.newValue);
    window.addEventListener(CODE_EVENT, onCode);
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CODE_EVENT, onCode);
      window.removeEventListener("storage", onStorage);
      wire.current?.close();
      wire.current = null;
    };
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CHANNEL);
    ch.current = c;
    // A TV that opens or reloads says hello; answer with what it should be showing.
    c.onmessage = (e: MessageEvent<DisplayMessage>) => {
      if (e.data?.type === "size") return onHello.current(e.data);
      if (e.data?.type !== "hello") return;
      onHello.current(e.data);
      if (last.current.frame) c.postMessage(last.current.frame);
      if (last.current.scene) c.postMessage(last.current.scene);
    };
    c.postMessage({ type: "ask" } satisfies DisplayMessage);
    return () => {
      c.close();
      ch.current = null;
    };
  }, []);

  const show = useCallback((scene: DisplayScene) => {
    const msg = { type: "scene" as const, scene, at: Date.now() };
    last.current.scene = msg;
    ch.current?.postMessage(msg);
    wire.current?.post(msg);
  }, []);

  const frame = useCallback((f: Omit<Frame, "type">) => {
    const msg: Frame = { type: "frame", ...f };
    last.current.frame = msg;
    ch.current?.postMessage(msg);
    if (wire.current) sendFrame.current(msg);
  }, []);

  const ping = useCallback((x: number, y: number) => {
    const msg = { type: "ping", x, y, at: Date.now() } satisfies DisplayMessage;
    ch.current?.postMessage(msg);
    wire.current?.post(msg);
  }, []);

  const openTv = useCallback(() => {
    window.open("/tv", "dm-tool-tv", "popup,width=1280,height=720");
  }, []);

  return useMemo(() => ({ show, frame, ping, openTv, tvSize }), [show, frame, ping, openTv, tvSize]);
}

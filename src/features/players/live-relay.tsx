"use client";

import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { CHANNEL, type DisplayMessage } from "@/features/display/protocol";
import { browserClient } from "@/lib/supabase/browser";
import type { Json } from "@/lib/supabase/types";
import { relayPlan, tableTopic, type LiveEvent, type PhoneFrame, type PhoneScene } from "./live";

type Status = "connecting" | "live" | "error";

/**
 * The DM's relay to player phones (F-10.09). It listens to the same BroadcastChannel as the TV
 * (ADR 0008), so whatever the TV shows also reaches phones: scenes go out on the campaign's
 * private Realtime topic, pre-fogged frames go to the private "table" bucket, and the latest
 * state is saved in table_live for phones that join late. Nothing DM-only ever enters here.
 */
export function LiveRelay({ campaignId, playUrl }: { campaignId: string; playUrl: string }) {
  const [status, setStatus] = useState<Status>("connecting");
  const [sent, setSent] = useState(0);
  const [last, setLast] = useState<string>("Nothing yet. Open the TV from the session cockpit and show something.");
  const [qr, setQr] = useState<string | null>(null);
  const tvRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    QRCode.toDataURL(playUrl, { margin: 1, width: 480 }).then(setQr, () => setQr(null));
  }, [playUrl]);

  useEffect(() => {
    const supabase = browserClient();
    let closed = false;
    let save: ReturnType<typeof setTimeout> | null = null;
    let pendingRow: { scene?: PhoneScene; initiative?: PhoneScene; frame?: PhoneFrame } = {};
    let uploading = false;
    let nextFrame: Extract<ReturnType<typeof relayPlan>, { kind: "frame" }> | null = null;

    const channel = supabase.channel(tableTopic(campaignId), { config: { private: true, broadcast: { ack: false } } });
    const send = (payload: LiveEvent) => {
      void channel.send({ type: "broadcast", event: "live", payload });
      setSent((n) => n + 1);
    };
    // Late joiners read table_live; writes are batched so token drags don't hammer the database.
    const persist = (patch: typeof pendingRow) => {
      pendingRow = { ...pendingRow, ...patch };
      if (save) return;
      save = setTimeout(async () => {
        save = null;
        const row = pendingRow;
        pendingRow = {};
        await supabase.from("table_live").upsert({
          campaign_id: campaignId,
          ...(row.scene ? { scene: row.scene as unknown as Json } : {}),
          ...(row.initiative ? { initiative: row.initiative as unknown as Json } : {}),
          ...(row.frame ? { frame: row.frame as unknown as Json } : {}),
          updated_at: new Date().toISOString(),
        });
      }, 1500);
    };

    const upload = async (f: NonNullable<typeof nextFrame>) => {
      uploading = true;
      const { error } = await supabase.storage
        .from("table")
        .upload(f.path, f.blob, { upsert: true, contentType: f.blob.type || "image/webp", cacheControl: "0" });
      uploading = false;
      if (closed) return;
      if (error) {
        setStatus("error");
        setLast(`Couldn't upload the map picture: ${error.message}`);
      } else {
        const frame: PhoneFrame = { mapId: f.mapId, frame: f.frame, path: f.path, width: f.width, height: f.height };
        send({ type: "frame", frame });
        persist({ frame });
      }
      // Only the newest frame matters; skip any that arrived while uploading.
      const queued = nextFrame;
      nextFrame = null;
      if (queued) void upload(queued);
    };

    const tv = new BroadcastChannel(CHANNEL);
    tvRef.current = tv;
    tv.onmessage = (e: MessageEvent<DisplayMessage>) => {
      const plan = relayPlan(e.data, campaignId);
      if (plan.kind === "scene") {
        send({ type: "scene", scene: plan.scene, at: Date.now() });
        persist({ scene: plan.scene, ...(plan.scene.mode === "initiative" ? { initiative: plan.scene } : {}) });
        setLast(describe(plan.scene));
      } else if (plan.kind === "frame") {
        if (uploading) nextFrame = plan;
        else void upload(plan);
      } else if (plan.kind === "ping") {
        send({ type: "ping", x: plan.x, y: plan.y, at: Date.now() });
      }
    };

    (async () => {
      await supabase.realtime.setAuth();
      channel.subscribe((s) => {
        if (closed) return;
        if (s === "SUBSCRIBED") {
          setStatus("live");
          // Ask the cockpit for what the TV is showing now.
          tv.postMessage({ type: "hello" } satisfies DisplayMessage);
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") setStatus("error");
      });
    })();

    return () => {
      closed = true;
      if (save) clearTimeout(save);
      tv.close();
      tvRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [campaignId]);

  const showQrOnTv = () => {
    if (!qr) return;
    tvRef.current?.postMessage({
      type: "scene",
      scene: { mode: "image", src: qr, caption: "Scan to follow along on your phone" },
      at: Date.now(),
    } satisfies DisplayMessage);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <span className={`size-2.5 rounded-full ${status === "live" ? "bg-good" : status === "error" ? "bg-bad" : "bg-muted"}`} aria-hidden />
        <p role="status" className="font-medium">
          {status === "live" ? "Phones are following the TV" : status === "error" ? "Not connected" : "Connecting…"}
        </p>
        <span className="ml-auto text-xs text-muted">{sent} updates sent</span>
      </div>
      <p className="text-sm text-muted">Last shown: {last}</p>
      <p className="text-sm text-muted">Keep this window open during play. Phones see what the TV sees, never your notes.</p>
      <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-surface p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
        {qr && <img src={qr} alt={`QR code for ${playUrl}`} className="size-48 rounded bg-white p-2" />}
        <p className="break-all text-center text-xs text-muted">{playUrl}</p>
        <p className="text-center text-sm">Players who already joined scan this to open the live view.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={showQrOnTv} disabled={!qr}>
          Show the code on the TV
        </button>
        <button type="button" className={buttonQuiet} onClick={() => window.close()}>
          Stop sharing
        </button>
      </div>
    </div>
  );
}

function describe(scene: PhoneScene) {
  switch (scene.mode) {
    case "blackout":
      return "Blank screen";
    case "title":
      return `Title card "${scene.title}"`;
    case "image":
      return scene.caption ? `Picture "${scene.caption}"` : "A picture";
    case "handout":
      return `Handout "${scene.handout.title}"`;
    case "model":
      return scene.caption ? `3D model "${scene.caption}"` : "A 3D model";
    case "initiative":
      return `Turn order, round ${scene.round || 1}`;
    case "map":
      return `Battle map with ${scene.tokens.length} tokens`;
  }
}

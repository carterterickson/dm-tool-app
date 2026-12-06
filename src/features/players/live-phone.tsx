"use client";

import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { nextState, readFrame, readScene, tableTopic, type LiveEvent, type PhoneFrame, type PhoneScene } from "./live";
import { PhoneScreen } from "./phone-screen";

/**
 * Live phone view (F-10.09): starts from the last saved table state, then follows the DM's
 * relay over the campaign's private Realtime topic. Nudges arrive live from player_nudges;
 * RLS only ever delivers this player's own rows.
 */
export function LivePhone({
  campaignId,
  userId,
  initial,
}: {
  campaignId: string;
  userId: string;
  initial: { scene: unknown; initiative: unknown; frame: unknown; frameUrl: string | null };
}) {
  const [state, setState] = useState(() => ({
    scene: readScene(initial.scene),
    initiative: readScene(initial.initiative),
  }));
  const [frameUrl, setFrameUrl] = useState(initial.frameUrl);
  const [nudge, setNudge] = useState<{ text: string } | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const supabase = browserClient();
    let closed = false;
    let lastFrame = readFrame(initial.frame)?.frame ?? -1;

    const loadFrame = async (f: PhoneFrame) => {
      if (f.frame < lastFrame) return;
      lastFrame = f.frame;
      const { data } = await supabase.storage.from("table").createSignedUrl(f.path, 3600);
      if (!closed && data?.signedUrl && f.frame === lastFrame) setFrameUrl(`${data.signedUrl}&v=${f.frame}`);
    };

    const table = supabase.channel(tableTopic(campaignId), { config: { private: true } });
    table.on("broadcast", { event: "live" }, ({ payload }: { payload: LiveEvent }) => {
      if (payload?.type === "scene") {
        const scene = readScene(payload.scene);
        if (scene) setState((prev) => nextState(prev, scene as PhoneScene));
      } else if (payload?.type === "frame") {
        const f = readFrame(payload.frame);
        if (f) void loadFrame(f);
      }
    });

    const mine = supabase
      .channel(`nudges:${campaignId}:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "player_nudges", filter: `user_id=eq.${userId}` },
        (p: { new: { campaign_id?: string; text?: string } }) => {
          if (p.new.campaign_id === campaignId && p.new.text) setNudge({ text: p.new.text });
        },
      );

    (async () => {
      await supabase.realtime.setAuth();
      if (closed) return;
      table.subscribe((s) => !closed && setConnected(s === "SUBSCRIBED"));
      mine.subscribe();
    })();

    return () => {
      closed = true;
      void supabase.removeChannel(table);
      void supabase.removeChannel(mine);
    };
  }, [campaignId, userId, initial.frame]);

  return (
    <PhoneScreen
      campaignId={campaignId}
      scene={state.scene}
      initiative={state.initiative}
      frameUrl={state.scene?.mode === "map" ? frameUrl : null}
      nudge={nudge}
      connected={connected}
    />
  );
}

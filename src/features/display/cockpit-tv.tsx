"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { CombatState } from "@/features/combat/combat";
import { COMBAT_CHANNEL } from "@/features/maps/map-workspace";
import { useDisplaySender } from "./sender";
import { tvInitiative } from "./protocol";
import { TvControls } from "./tv-controls";

/**
 * The cockpit's TV corner (F-05.09): push blackout, a title card or initiative, open maps for
 * this session, and share the live fight with open map tabs (HP rings and turn glow).
 */
export function CockpitTv({ combat, title, worldId, sessionId }: { combat: CombatState; title: string; worldId: string; sessionId: string }) {
  const tv = useDisplaySender();
  const ch = useRef<BroadcastChannel | null>(null);
  const latest = useRef(combat);
  useEffect(() => {
    latest.current = combat;
  }, [combat]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(COMBAT_CHANNEL);
    c.onmessage = (e) => e.data?.ask && c.postMessage({ combat: latest.current });
    ch.current = c;
    return () => c.close();
  }, []);

  const showing = useRef(false);
  useEffect(() => {
    ch.current?.postMessage({ combat });
    // Keep initiative on the TV current once Carter has put it there.
    if (showing.current && combat.combatants.length) tv.show(tvInitiative(combat));
  }, [combat, tv]);

  return (
    <div id="cockpit-tv" className="flex scroll-mt-28 flex-col gap-2">
      <TvControls tv={{ ...tv, show: (s) => ((showing.current = s.mode === "initiative"), tv.show(s)) }} combat={combat} title={title} />
      <Link href={`/w/${worldId}/maps?s=${sessionId}`} className="text-sm underline">
        Battle maps for this session
      </Link>
      <Link href={`/w/${worldId}/handouts?s=${sessionId}`} className="text-sm underline">
        Handouts (revealing one marks its clue found)
      </Link>
    </div>
  );
}

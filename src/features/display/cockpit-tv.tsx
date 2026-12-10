"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { CombatState } from "@/features/combat/combat";
import { COMBAT_CHANNEL, type FightMessage } from "@/features/maps/fight";
import { useDisplaySender } from "./sender";
import { tvInitiative } from "./protocol";
import { TvControls } from "./tv-controls";

/** Same name as block-run's TV_SHOW_EVENT; kept here so the TV corner doesn't import Run. */
const TV_SHOW_EVENT = "dmtool:tv-show";

/**
 * The cockpit's TV corner (F-05.09): push blackout, a title card or initiative, open maps for
 * this session, and share the live fight with open map tabs (HP rings and turn glow).
 */
export function CockpitTv({ combat, combatId, title, worldId, sessionId }: { combat: CombatState; combatId?: string; title: string; worldId: string; sessionId: string }) {
  const tv = useDisplaySender();
  const ch = useRef<BroadcastChannel | null>(null);
  // The fight's saved row travels with it, so a map tab saves to the same row (and drops an old one).
  const latest = useRef<FightMessage>({ combat, combatId, sessionId, from: "run" });
  useEffect(() => {
    latest.current = { combat, combatId, sessionId, from: "run" };
  }, [combat, combatId, sessionId]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(COMBAT_CHANNEL);
    c.onmessage = (e) => e.data?.ask && c.postMessage(latest.current);
    ch.current = c;
    return () => c.close();
  }, []);

  const showing = useRef(false);
  // "Set the scene" on a block puts its picture on the TV (Stage 4).
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ src?: string; caption?: string }>).detail;
      if (!d?.src) return;
      // The picture stays up: stop following initiative until the DM shows it again.
      showing.current = false;
      tv.show({ mode: "image", src: d.src, caption: d.caption });
    };
    window.addEventListener(TV_SHOW_EVENT, on);
    return () => window.removeEventListener(TV_SHOW_EVENT, on);
  }, [tv]);

  useEffect(() => {
    ch.current?.postMessage({ combat, combatId, sessionId, from: "run" } satisfies FightMessage);
    // Keep initiative on the TV current once Carter has put it there.
    if (showing.current && combat.combatants.length) tv.show(tvInitiative(combat));
  }, [combat, combatId, sessionId, tv]);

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

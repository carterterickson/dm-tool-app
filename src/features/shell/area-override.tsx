"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useLayoutEffect, type ReactNode } from "react";
import type { AreaKey } from "./nav";
import type { Parent } from "./parent";

/**
 * Lets a page tell the shell which area it belongs to when the path can't say:
 * a session's Prep, Debrief, Log and Recap follow the session (Carter's choice 5):
 * Prep and an Up link to Home before it's played, Remember after.
 */
export type Override = { pathname: string; area: AreaKey; back: Parent | null };
const Ctx = createContext<(o: Override | null) => void>(() => {});

export function AreaOverrideProvider({ set, children }: { set: (o: Override | null) => void; children: ReactNode }) {
  return <Ctx.Provider value={set}>{children}</Ctx.Provider>;
}

/** Drawn by a session's layout. The Run cockpit keeps its own area. */
export function SessionArea({ base, played }: { base: string; played: boolean }) {
  const set = useContext(Ctx);
  const pathname = usePathname();
  const run = /\/run\/?$/.test(pathname);
  useLayoutEffect(() => {
    if (run) return;
    set({
      pathname,
      area: played ? "remember" : "prep",
      back: played ? { href: `${base}/remember`, label: "Remember" } : { href: base, label: "Home" },
    });
    return () => set(null);
  }, [set, pathname, run, played, base]);
  return null;
}

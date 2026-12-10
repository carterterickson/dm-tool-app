"use client";

import { useState } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { homeIdea } from "./actions";
import { HOMES, type Home } from "./intake";

type Opt = { id: string; label: string };
const small = "min-h-9 min-w-0 rounded-md border border-border bg-surface px-2 text-base sm:text-sm";

/** Give an idea one home: the second picker changes with the home (session, PC or faction). */
export function HomePicker({ id, worldId, sessions, pcs, factions }: { id: string; worldId: string; sessions: Opt[]; pcs: Opt[]; factions: Opt[] }) {
  const homes = HOMES.filter((h) => (h.key === "arc" ? pcs.length > 0 : h.key === "faction" ? factions.length > 0 : h.section ? sessions.length > 0 : true));
  const [home, setHome] = useState<Home>(homes[0]?.key ?? "park");
  const h = HOMES.find((x) => x.key === home)!;
  const second = home === "arc" ? { name: "pcId", label: "PC", opts: pcs } : home === "faction" ? { name: "factionId", label: "Faction", opts: factions } : h.section ? { name: "sessionId", label: "Session", opts: sessions } : null;
  return (
    <form action={homeIdea} className="flex flex-wrap gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="worldId" value={worldId} />
      <label className="sr-only" htmlFor={`home-${id}`}>
        Give it a home
      </label>
      <select id={`home-${id}`} name="home" value={home} onChange={(e) => setHome(e.target.value as Home)} className={`${small} flex-1`}>
        {homes.map((x) => (
          <option key={x.key} value={x.key}>
            {x.label}
          </option>
        ))}
      </select>
      {second && (
        <>
          <label className="sr-only" htmlFor={`home2-${id}`}>
            {second.label}
          </label>
          <select key={second.name} id={`home2-${id}`} name={second.name} required className={`${small} w-full basis-full sm:w-auto sm:basis-auto sm:flex-1`}>
            {second.opts.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </>
      )}
      <button className={`${buttonQuiet} min-h-9 shrink-0`}>{home === "park" ? "Park it" : "Send it there"}</button>
    </form>
  );
}

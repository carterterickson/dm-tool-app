"use client";

// Add creatures on the map (combat-on-the-map pick A, Dec 10 2026): search the DM's library with
// CR, type and "my books" filters; + drops a token sized to the creature into a free spot and adds
// it to the fight. Fighters who are in the fight but not on the map yet are listed too.

import { useEffect, useState } from "react";
import { formatCr } from "@/features/compendium/monster";
import type { Combatant } from "@/features/combat/combat";
import { waves } from "@/features/encounters/encounter";
import type { CreatureHit, MapEncounters } from "./fight-actions";
import type { MapsApi } from "./api";

const field = "h-9 rounded-md border border-border bg-surface px-2 text-sm";
const plus = "grid size-8 shrink-0 place-items-center rounded-md border border-border bg-surface text-base font-semibold hover:bg-accent-soft disabled:opacity-50";
const CR_BANDS = ["", "0-1", "2-4", "5-10", "11-16", "17+"] as const;
const TYPES = ["", "aberration", "beast", "celestial", "construct", "dragon", "elemental", "fey", "fiend", "giant", "humanoid", "monstrosity", "ooze", "plant", "undead"];

export function CreatureDrawer({
  api,
  onAdd,
  offMap,
  onPlace,
  onCustom,
  onClose,
  campaignId,
  onEncounter,
}: {
  api: MapsApi;
  /** The campaign whose prepped encounters can be dropped on the map. */
  campaignId?: string | null;
  onEncounter: (data: MapEncounters, id: string, round: number) => void;
  /** Add `count` of a creature from the library. */
  onAdd: (hit: CreatureHit, count: number) => Promise<void>;
  /** In the fight but with no token yet (the party added in Run, say). */
  offMap: Combatant[];
  onPlace: (c: Combatant) => void;
  onCustom: (c: { name: string; hp: number; side: "foe" | "ally" | "pc" }) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [cr, setCr] = useState<(typeof CR_BANDS)[number]>("");
  const [type, setType] = useState("");
  const [mine, setMine] = useState(false);
  const [hits, setHits] = useState<CreatureHit[] | null>(null);
  // The words the shown hits were fetched for; while a newer search runs, the list narrows
  // right away by name and says "Searching…" (card #545: results felt like they waited for Enter).
  const [hitsFor, setHitsFor] = useState("");
  const [count, setCount] = useState("1");
  const [busy, setBusy] = useState<string | null>(null);
  const [prepped, setPrepped] = useState<MapEncounters | null>(null);
  const [pick, setPick] = useState("");
  const [added, setAdded] = useState<string[]>([]);

  useEffect(() => {
    if (!campaignId || !api.mapEncounters) return;
    let stale = false;
    api.mapEncounters(campaignId).then((d) => !stale && setPrepped(d)).catch(() => {});
    return () => {
      stale = true;
    };
  }, [api, campaignId]);
  const options = (prepped?.list ?? []).flatMap((e) => [
    ...(e.groups.some((g) => g.round === 1) ? [{ key: `${e.id}:1`, id: e.id, round: 1, label: e.name }] : []),
    ...waves(e.groups).map((r) => ({ key: `${e.id}:${r}`, id: e.id, round: r, label: `${e.name} · round ${r} wave` })),
  ]);
  const chosen = options.find((o) => o.key === pick) ?? options[0];

  useEffect(() => {
    if (!api.browseCreatures) return;
    let stale = false;
    const key = JSON.stringify([q, cr, type, mine]);
    const t = setTimeout(() => {
      api.browseCreatures!({ q, cr, type, mine })
        .then((h) => {
          if (stale) return;
          setHits(h);
          setHitsFor(key);
        })
        .catch(() => {
          if (stale) return;
          setHits([]);
          setHitsFor(key);
        });
    }, 150);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [api, q, cr, type, mine]);

  const searching = hits !== null && hitsFor !== JSON.stringify([q, cr, type, mine]);
  const words = q.trim().toLowerCase();
  const shown = searching && words ? hits.filter((h) => h.name.toLowerCase().includes(words)) : hits;

  return (
    <section aria-label="Add creatures" className="flex min-h-0 flex-col gap-2 [&>*:not(ul)]:shrink-0">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold">Add creatures</h2>
        <button type="button" onClick={onClose} className="text-sm text-muted hover:text-text" aria-label="Close Add creatures" title="Close (T)">
          «
        </button>
      </div>
      {prepped && chosen && (
        <div className="flex flex-col gap-1.5 border-b border-border pb-2" aria-label="From your prep">
          <span className="text-xs font-semibold text-muted">From your prep</span>
          <div className="flex gap-1.5">
            <select aria-label="Prepped encounter" className={`${field} min-w-0 flex-1`} value={chosen.key} onChange={(e) => setPick(e.target.value)}>
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                  {added.includes(o.key) ? " (added)" : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={plus}
              aria-label={`Add encounter ${chosen.label}`}
              title="Every foe in it joins the fight, with tokens"
              onClick={() => {
                onEncounter(prepped, chosen.id, chosen.round);
                setAdded((a) => [...a, chosen.key]);
              }}
            >
              +
            </button>
          </div>
        </div>
      )}
      <input type="search" aria-label="Search your library" placeholder="Search your library…" className={`${field} w-full text-base sm:text-sm`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="grid grid-cols-2 gap-1.5">
        <select aria-label="Challenge rating" className={field} value={cr} onChange={(e) => setCr(e.target.value as typeof cr)}>
          {CR_BANDS.map((b) => (
            <option key={b} value={b}>
              {b ? `CR ${b}` : "Any CR"}
            </option>
          ))}
        </select>
        <select aria-label="Creature type" className={field} value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {t ? t[0].toUpperCase() + t.slice(1) : "Any type"}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          My books only
        </label>
        <label className="ml-auto flex items-center gap-1">
          Add
          <input aria-label="How many" inputMode="numeric" className={`${field} w-11 text-center`} value={count} onChange={(e) => setCount(e.target.value.replace(/[^\d]/g, "").slice(0, 2))} />
        </label>
      </div>
      <ul className="flex min-h-0 flex-col gap-0.5 overflow-y-auto" aria-label="Creatures">
        {hits === null && <li className="text-sm text-muted">Loading…</li>}
        {searching && (
          <li className="text-xs text-muted" role="status">
            Searching…
          </li>
        )}
        {!searching && shown?.length === 0 && <li className="text-sm text-muted">Nothing matches. Try fewer filters.</li>}
        {shown?.map((h) => (
          <li key={h.id} className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-surface-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{h.name}</span>
              <span className="block truncate text-xs text-muted">
                CR {formatCr(h.cr)} · {[h.size, h.type].filter(Boolean).join(" ")}
                {h.mine ? ` · ${h.source}` : ""}
              </span>
            </span>
            <button
              type="button"
              className={plus}
              aria-label={`Add ${h.name}`}
              disabled={busy === h.id}
              onClick={async () => {
                setBusy(h.id);
                await onAdd(h, Math.min(12, Math.max(1, Number(count) || 1))).finally(() => setBusy(null));
              }}
            >
              +
            </button>
          </li>
        ))}
      </ul>
      {offMap.length > 0 && (
        <div className="flex flex-col gap-0.5 border-t border-border pt-2" aria-label="Not on the map yet">
          <span className="text-xs font-semibold text-muted">In the fight, not on the map</span>
          {offMap.map((c) => (
            <div key={c.id} className="flex items-center gap-2 px-1 py-0.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <button type="button" className={plus} aria-label={`Place ${c.name}`} onClick={() => onPlace(c)}>
                +
              </button>
            </div>
          ))}
        </div>
      )}
      <form
        className="flex flex-wrap gap-1.5 border-t border-border pt-2"
        aria-label="Add your own"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const name = String(f.get("name") || "").trim();
          if (!name) return;
          onCustom({ name, hp: Math.max(1, Number(f.get("hp")) || 1), side: (f.get("side") as "foe" | "ally" | "pc") || "foe" });
          e.currentTarget.reset();
        }}
      >
        <input name="name" aria-label="Your own: name" placeholder="Your own creature: name" className={`${field} w-full basis-full`} />
        <input name="hp" aria-label="Your own: HP" placeholder="HP" inputMode="numeric" className={`${field} min-w-0 flex-1`} />
        <select name="side" aria-label="Your own: side" className={field}>
          <option value="foe">Foe</option>
          <option value="ally">Ally</option>
          <option value="pc">PC</option>
        </select>
        <button className={plus} aria-label="Add your own">
          +
        </button>
      </form>
    </section>
  );
}

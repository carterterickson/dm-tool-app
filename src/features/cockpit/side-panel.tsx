"use client";

import Link from "next/link";
import { forwardRef, useEffect, useMemo, useState, type ReactNode } from "react";
import { StatBlock } from "@/features/compendium/stat-block";
import type { MonsterData } from "@/features/compendium/monster";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { matchEntities, type SearchEntry } from "@/features/lore/search";
import type { CockpitApi, RuleEntry, RuleHit } from "./api";
import { ATTITUDES, shiftAttitude, type Roleplay } from "./roleplay";

export type Pin = { kind: "entity"; id: string } | { kind: "rule"; id: string };

/** Cockpit search (F-05.02): lore and rules in one box; Enter pins the top result. */
export const SearchPins = forwardRef<HTMLInputElement, {
  worldId: string;
  index: SearchEntry[];
  boost: Set<string>;
  api: CockpitApi;
  pins: Pin[];
  setPins: (fn: (p: Pin[]) => Pin[]) => void;
  rules: Record<string, RuleEntry>;
  roleplay?: Record<string, Roleplay>;
  /** Tonight's NPCs, offered as one-tap pins (#125). */
  suggest?: { id: string; name: string; where?: string }[];
  /** Called after an NPC's attitude changes, to log it (T-05.08.02). */
  onAttitude?: (npc: { id: string; name: string }, from: string, to: string) => void;
  /** Extra action under a pinned entry's card, such as Reveal to players in a block session (Codex on #527). */
  pinAction?: (e: SearchEntry) => ReactNode;
}>(function SearchPins({ worldId, index, boost, api, pins, setPins, rules, roleplay, suggest = [], onAttitude, pinAction }, ref) {
  const [attitudes, setAttitudes] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [hitState, setRuleHits] = useState<RuleHit[]>([]);
  const ruleHits = q.trim().length >= 2 ? hitState : [];
  const lore = useMemo(() => matchEntities(index, q, 6, boost), [index, q, boost]);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => api.searchRules(q).then(setRuleHits), 200);
    return () => clearTimeout(t);
  }, [q, api]);
  const pin = (p: Pin) => {
    setPins((all) => [p, ...all.filter((x) => !(x.kind === p.kind && x.id === p.id))].slice(0, 8));
    setQ("");
  };
  const byId = new Map(index.map((e) => [e.id, e]));
  const unpinned = suggest.filter((r) => !pins.some((x) => x.kind === "entity" && x.id === r.id)).slice(0, pins.length ? 4 : 8);

  return (
    <section aria-label="Search and pinned cards" className="flex flex-col gap-2">
      <div className="relative">
        <label htmlFor="cockpit-search" className="sr-only">
          Search lore and rules
        </label>
        <input
          ref={ref}
          id="cockpit-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (lore[0]) pin({ kind: "entity", id: lore[0].id });
              else if (ruleHits[0]) pin({ kind: "rule", id: ruleHits[0].id });
            }
            if (e.key === "Escape") setQ("");
          }}
          placeholder="Search lore and rules  ( / )"
          aria-keyshortcuts="/"
          className="min-h-10 w-full rounded-md border border-border bg-surface-2 px-3 text-sm"
        />
        {q.trim() && (lore.length > 0 || ruleHits.length > 0) && (
          <ul className="absolute right-0 left-0 z-20 mt-1 max-h-80 overflow-auto rounded-md border border-border bg-surface p-1 shadow-lg">
            {lore.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => pin({ kind: "entity", id: e.id })} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent-soft">
                  <TypeBadge type={e.type} />
                  <span className="font-medium">{e.name}</span>
                  <span className="truncate text-xs text-muted">{e.summary}</span>
                </button>
              </li>
            ))}
            {ruleHits.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => pin({ kind: "rule", id: h.id })} className="flex w-full flex-col rounded px-2 py-1.5 text-left text-sm hover:bg-accent-soft">
                  <span>
                    <span className="mr-2 rounded bg-surface-2 px-1 font-mono text-[11px] text-muted">{h.kind}</span>
                    <span className="font-medium">{h.name}</span>
                  </span>
                  <span className="truncate text-xs text-muted">{h.summary}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {pins.length === 0 && <p className="text-xs text-muted">Search above, or pin an NPC below. Pinned NPCs, places and stat blocks show here with their attitude meter.</p>}
      {unpinned.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-2" aria-label="Pin an NPC from tonight">
          <span className="eyebrow px-1">Pin an NPC</span>
          <ul className="flex flex-col">
            {unpinned.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => pin({ kind: "entity", id: r.id })} aria-label={`Pin ${r.name}`} className="flex min-h-10 w-full items-center gap-2 rounded px-2 text-left text-sm hover:bg-accent-soft">
                  <span className="text-muted" aria-hidden>
                    <PinGlyph />
                  </span>
                  <span className="truncate font-medium">{r.name}</span>
                  {r.where && <span className="truncate text-xs text-muted">{r.where}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {pins.map((p) => (
          <li key={`${p.kind}-${p.id}`} className="relative">
            <button
              type="button"
              aria-label="Unpin"
              onClick={() => setPins((all) => all.filter((x) => !(x.kind === p.kind && x.id === p.id)))}
              className="absolute top-1 right-1 z-10 px-1 text-xs text-muted hover:text-text"
            >
              ✕
            </button>
            {p.kind === "entity" ? (
              <EntityCard
                worldId={worldId}
                e={byId.get(p.id)}
                rp={roleplay?.[p.id]}
                attitude={attitudes[p.id] ?? roleplay?.[p.id]?.attitude ?? ""}
                onShift={
                  api.setAttitude
                    ? async (dir) => {
                        const e = byId.get(p.id);
                        if (!e) return;
                        const from = attitudes[p.id] ?? roleplay?.[p.id]?.attitude ?? "";
                        const to = shiftAttitude(from, dir);
                        if (to === from) return;
                        setAttitudes((a) => ({ ...a, [p.id]: to }));
                        try {
                          await api.setAttitude!({ entityId: p.id, attitude: to });
                          onAttitude?.({ id: e.id, name: e.name }, from, to);
                          // The parent now holds the saved attitude for every look-up: drop the local copy.
                          // An NPC with no roleplay notes isn't in that data, so it keeps its own (Codex on #527).
                          if (onAttitude && roleplay?.[p.id])
                            setAttitudes((a) => {
                              const next = { ...a };
                              delete next[p.id];
                              return next;
                            });
                        } catch {
                          setAttitudes((a) => ({ ...a, [p.id]: from }));
                        }
                      }
                    : undefined
                }
              />
            ) : rules[p.id] ? (
              rules[p.id].kind === "creature" ? (
                <StatBlock m={rules[p.id].data as unknown as MonsterData} source={rules[p.id].source} />
              ) : (
                <RuleCard r={rules[p.id]} />
              )
            ) : (
              <p className="rounded-lg border border-border p-3 text-sm text-muted">Loading…</p>
            )}
            {p.kind === "entity" && pinAction && byId.get(p.id) && <div className="mt-1.5 flex justify-end">{pinAction(byId.get(p.id)!)}</div>}
          </li>
        ))}
      </ul>
    </section>
  );
});

function EntityCard({
  worldId,
  e,
  rp,
  attitude,
  onShift,
}: {
  worldId: string;
  e?: SearchEntry;
  rp?: Roleplay;
  attitude: string;
  onShift?: (dir: 1 | -1) => void;
}) {
  if (!e) return <p className="rounded-lg border border-border p-3 text-sm text-muted">Not found.</p>;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-3 pr-6 text-sm">
      <span className="flex items-center gap-2">
        <TypeBadge type={e.type} />
        <Link href={`/w/${worldId}/lore/${e.id}`} target="_blank" className="font-medium hover:underline">
          {e.name}
        </Link>
        {e.status && <span className="text-xs text-muted">{e.status}</span>}
      </span>
      {e.aliases.length > 0 && <span className="text-xs text-muted">Also: {e.aliases.join(", ")}</span>}
      {e.summary && <span>{e.summary}</span>}
      {e.type === "npc" && onShift && <AttitudeMeter name={e.name} value={attitude} onShift={onShift} />}
      {rp && <RoleplayCard rp={rp} worldId={worldId} />}
    </div>
  );
}

/** How to play this NPC right now (F-05.08): voice first, then what they want, say and hide. */
const ATT_TONE: Record<string, string> = { hostile: "text-bad", wary: "text-warn", neutral: "text-muted", friendly: "text-good", allied: "text-good" };

/** Five-step attitude with colder/warmer buttons (T-05.08.02). */
function AttitudeMeter({ name, value, onShift }: { name: string; value: string; onShift: (dir: 1 | -1) => void }) {
  const at = ATTITUDES.indexOf((value || "neutral") as (typeof ATTITUDES)[number]);
  return (
    <div role="group" aria-label={`${name}'s attitude`} className="flex items-center gap-2">
      <button type="button" onClick={() => onShift(-1)} disabled={at <= 0} aria-label="Colder" className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-40">
        −
      </button>
      <span className="flex flex-1 items-center gap-1" aria-hidden>
        {ATTITUDES.map((a, i) => (
          <span key={a} className={`h-1.5 flex-1 rounded-full ${i <= at ? (at <= 1 ? "bg-bad" : at === 2 ? "bg-muted" : "bg-good") : "bg-surface-2"}`} />
        ))}
      </span>
      <span className={`w-16 text-right text-xs font-semibold capitalize ${ATT_TONE[value || "neutral"]}`} aria-live="polite">
        {value || "neutral"}
      </span>
      <button type="button" onClick={() => onShift(1)} disabled={at >= ATTITUDES.length - 1} aria-label="Warmer" className="grid h-8 w-8 place-items-center rounded-md border border-border disabled:opacity-40">
        +
      </button>
    </div>
  );
}

function RoleplayCard({ rp, worldId }: { rp: Roleplay; worldId: string }) {
  const row = (label: string, v: string) =>
    v ? (
      <p>
        <span className="text-xs font-semibold text-muted uppercase">{label}</span> {v}
      </p>
    ) : null;
  return (
    <div className="mt-1 flex flex-col gap-1 border-t border-border pt-2" aria-label="Roleplay">
      {rp.pronounce && <p className="text-xs text-muted">Say it: <span className="font-medium text-text">{rp.pronounce}</span></p>}
      {row("Voice", rp.voice)}
      {row("Plays like", rp.like)}
      {row("Wants", rp.want)}
      {rp.says.length > 0 && (
        <div className="rounded-md bg-dm-only-soft px-2 py-1 text-dm-only">
          <span className="text-xs font-semibold uppercase">Might say</span>
          <ul className="flex flex-col gap-0.5">
            {rp.says.map((l) => (
              <li key={l}>&ldquo;{l}&rdquo;</li>
            ))}
          </ul>
        </div>
      )}
      {(rp.pressure || rp.secret || rp.knows.length > 0) && (
        <div className="flex flex-col gap-0.5 rounded-md bg-dm-only-soft px-2 py-1 text-dm-only">
          {rp.pressure && <p><span className="text-xs font-semibold uppercase">Under pressure</span> {rp.pressure}</p>}
          {rp.secret && <p><span className="text-xs font-semibold uppercase">Secret</span> {rp.secret}</p>}
          {rp.knows.length > 0 && (
            <p>
              <span className="text-xs font-semibold uppercase">Knows</span>{" "}
              {rp.knows.map((k, i) => (
                <span key={k.id}>
                  {i > 0 && ", "}
                  <Link href={`/w/${worldId}/lore/${k.id}`} target="_blank" className="underline">{k.name}</Link>
                </span>
              ))}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Spells, items, conditions and rules as plain text cards (T-05.04.02, T-05.04.04). */
function RuleCard({ r }: { r: RuleEntry }) {
  const d = r.data as Record<string, unknown>;
  const desc = Array.isArray(d.desc) ? (d.desc as string[]).join("\n\n") : typeof d.desc === "string" ? d.desc : "";
  const higher = Array.isArray(d.higher_level) ? (d.higher_level as string[]).join(" ") : "";
  const meta = [
    d.level !== undefined && `Level ${d.level}`,
    typeof d.school === "object" && d.school && (d.school as { name?: string }).name,
    d.casting_time as string,
    d.range as string,
    Array.isArray(d.components) && (d.components as string[]).join(", "),
    d.duration as string,
    d.concentration === true && "Concentration",
  ].filter(Boolean);
  return (
    <article className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-3 pr-6 text-sm">
      <h3 className="font-semibold">{r.name}</h3>
      {meta.length > 0 && <p className="text-xs text-muted">{meta.join(" · ")}</p>}
      <p className="whitespace-pre-line">{desc || "No description in the data."}</p>
      {higher && <p className="text-muted">{higher}</p>}
      {r.source && <p className="text-xs text-muted">Source: {r.source}</p>}
    </article>
  );
}

function PinGlyph() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2h4l-.5 4 2.5 2.5H4L6.5 6z" />
      <path d="M8 8.5V14" />
    </svg>
  );
}

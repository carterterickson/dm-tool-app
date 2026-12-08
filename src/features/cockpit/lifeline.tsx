"use client";

import { useState } from "react";
import type { SearchEntry } from "@/features/lore/search";
import { quickComplication, quickEncounter, quickNpc, quickPlace, quickRumor, type QuickNpc, type QuickPlace } from "@/features/lifeline/tables";

type Card =
  | { kind: "npc"; npc: QuickNpc }
  | { kind: "place"; place: QuickPlace }
  | { kind: "rumor"; text: string }
  | { kind: "encounter"; text: string; monsters: string[] }
  | { kind: "complication"; text: string };

const KINDS = [
  ["npc", "NPC"],
  ["place", "Place"],
  ["rumor", "Rumor"],
  ["encounter", "Encounter"],
  ["complication", "Complication"],
] as const;

/**
 * Off-script lifeline (F-05.06): one button, five kinds of instant content.
 * Shows unused lore from Carter's own world first, then a fresh roll.
 * "Make it canon" saves NPCs and places as stub entities tagged improvised.
 */
export function Lifeline({
  index,
  partyLevel,
  sessionNumber,
  onCanon,
  onLog,
  onFight,
  onPin,
  open: openProp,
  onOpenChange,
  bare,
}: {
  /** Inside the Off script! panel: no heading or close button of its own. */
  bare?: boolean;
  /** When given, the parent owns the toggle (the cockpit puts it in its top bar). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  index: SearchEntry[];
  partyLevel: number;
  sessionNumber: number;
  onCanon: (input: { name: string; type: "npc" | "location"; summary: string; fields: Record<string, string> }) => Promise<void>;
  onLog: (text: string) => Promise<void>;
  onFight: (monsters: string[]) => Promise<void>;
  onPin: (id: string) => void;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : ownOpen;
  const setOpen = (next: boolean) => (onOpenChange ?? setOwnOpen)(next);
  const [card, setCard] = useState<Card | null>(null);
  const [saved, setSaved] = useState("");
  const [fromWorld, setFromWorld] = useState<SearchEntry[]>([]);

  const roll = (kind: Card["kind"]) => {
    const rng = Math.random;
    setSaved("");
    const world = { npcs: index.filter((e) => e.type === "npc").map((e) => e.name), places: index.filter((e) => e.type === "location").map((e) => e.name) };
    const pool = index.filter((e) => (kind === "npc" ? e.type === "npc" && e.status !== "dead" : kind === "place" ? e.type === "location" : false) && !e.tags.includes("used"));
    setFromWorld([...pool].sort(() => rng() - 0.5).slice(0, 3));
    if (kind === "npc") setCard({ kind, npc: quickNpc(rng) });
    if (kind === "place") setCard({ kind, place: quickPlace(rng) });
    if (kind === "rumor") setCard({ kind, text: quickRumor(rng, world) });
    if (kind === "encounter") {
      const e = quickEncounter(rng, partyLevel);
      setCard({ kind, text: e.text, monsters: e.monsters });
    }
    if (kind === "complication") setCard({ kind, text: quickComplication(rng) });
  };

  const save = async () => {
    if (!card) return;
    if (card.kind === "npc") {
      const n = card.npc;
      await onCanon({ name: n.name, type: "npc", summary: `${n.role[0].toUpperCase()}${n.role.slice(1)}`, fields: { role: n.role, want: n.want, voice: `${n.voice}; ${n.quirk}` } });
      setSaved(`${n.name} saved as an NPC (tagged improvised-s${sessionNumber}).`);
    } else if (card.kind === "place") {
      const p = card.place;
      await onCanon({ name: p.name, type: "location", summary: `A ${p.kind}`, fields: { aspects: p.aspects.join("; "), who: `${p.occupant.name}, ${p.occupant.role}` } });
      setSaved(`${p.name} saved as a place.`);
    } else if (card.kind === "encounter") {
      await onFight(card.monsters);
      setSaved("Added to combat.");
    } else {
      await onLog(card.text);
      setSaved("Logged to session notes.");
    }
  };

  return (
    <section aria-label="Off-script lifeline" className="flex flex-col gap-2">
      {bare ? null : controlled ? (
        open && (
          <div className="flex items-center justify-between">
            <h2 className="eyebrow text-lifeline">Off-script</h2>
            <button type="button" onClick={() => setOpen(false)} className="min-h-9 rounded-md px-2 text-xs text-muted hover:bg-surface-2">
              Close
            </button>
          </div>
        )
      ) : (
        <OffScriptButton open={open} onClick={() => setOpen(!open)} className="self-start" />
      )}
      {open && (
        <div className="flex flex-col gap-2 rounded-lg border border-lifeline/40 bg-surface p-2">
          {/* Fills by the box's own width, not the screen's, so labels never spill out of a narrow column (note on #343). */}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1">
            {KINDS.map(([k, label]) => (
              <button key={k} type="button" onClick={() => roll(k)} className={`min-h-9 min-w-0 rounded-md border px-1.5 py-1 text-xs leading-tight font-medium break-words ${card?.kind === k ? "border-lifeline bg-lifeline/10" : "border-border"}`}>
                {label}
              </button>
            ))}
          </div>
          {fromWorld.length > 0 && (
            <div className="text-xs">
              <span className="text-muted">From your world first: </span>
              {fromWorld.map((e, i) => (
                <span key={e.id}>
                  {i > 0 && ", "}
                  <button type="button" onClick={() => onPin(e.id)} className="font-medium text-accent underline" title={e.summary}>
                    {e.name}
                  </button>
                </span>
              ))}
            </div>
          )}
          {card && (
            <div className="flex flex-col gap-1 rounded-md bg-surface-2 p-2 text-sm" aria-live="polite">
              {card.kind === "npc" && (
                <>
                  <p className="font-semibold">{card.npc.name}</p>
                  <p>
                    {card.npc.role}, wants {card.npc.want}.
                  </p>
                  <p className="text-muted">
                    Voice: {card.npc.voice}. {card.npc.quirk[0].toUpperCase() + card.npc.quirk.slice(1)}.
                  </p>
                </>
              )}
              {card.kind === "place" && (
                <>
                  <p className="font-semibold">{card.place.name}</p>
                  <ul className="list-disc pl-4">
                    {card.place.aspects.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                  <p className="text-muted">
                    Run by {card.place.occupant.name}, {card.place.occupant.role}, who wants {card.place.occupant.want}.
                  </p>
                </>
              )}
              {(card.kind === "rumor" || card.kind === "complication") && <p>{card.text}</p>}
              {card.kind === "encounter" && (
                <>
                  <p>{card.text}</p>
                  <p className="text-muted">{card.monsters.join(", ")}</p>
                </>
              )}
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => roll(card.kind)} className="min-h-9 rounded-md border border-border px-3 text-xs">
                  Reroll
                </button>
                <button type="button" onClick={save} className="min-h-9 rounded-md bg-accent px-3 text-xs font-medium text-accent-text">
                  {card.kind === "encounter" ? "Fight!" : card.kind === "npc" || card.kind === "place" ? "Make it canon" : "Log it"}
                </button>
              </div>
              {saved && <p className="text-xs text-good" role="status">{saved}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** The Off-script trigger: small and loud, like the prototype's top-bar button. */
export function OffScriptButton({ open, onClick, className = "" }: { open: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md bg-lifeline px-3 text-sm font-semibold text-lifeline-text hover:opacity-90 sm:min-h-9 ${className}`}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="currentColor">
        <path d="M8 1l1.6 4.4L14 7l-4.4 1.6L8 13l-1.6-4.4L2 7l4.4-1.6z" />
      </svg>
      Off-script!
    </button>
  );
}

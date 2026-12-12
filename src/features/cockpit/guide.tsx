"use client";

// Guided Run (Carter's pick on #464, option A with his notes): a published-adventure layout for the
// laptop. Contents, party, look-up and music on the left; the block as a book in the middle; what's
// coming up on the right. No tabs: notes and the TV open from the top row, combat opens full screen.

import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { CombatState } from "@/features/combat/combat";
import type { CockpitProps } from "./api";
import { blockChecks, leadsIn, passiveNoticers, plainLines, type Check, type Lead } from "./checks";
import type { RunBlock } from "./run-blocks";
import { TableModeClass } from "./table-mode";

/** A button that opens a panel under it. Closes on Escape or a click outside. */
export function Popover({
  label,
  icon,
  open,
  onOpenChange,
  children,
  align = "right",
  width = "26rem",
  className = "",
  keepMounted = false,
  soft = false,
}: {
  label: ReactNode;
  icon?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  align?: "left" | "right";
  width?: string;
  className?: string;
  /** Keep the contents mounted while closed, for tools that listen in the background (the TV sender). */
  keepMounted?: boolean;
  /** Soft pill: sunken fill and no outline, for the tools in Run's top row. */
  soft?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Portaled out of the cockpit, so it takes Dim, High contrast and Large text from context.
  const modeClass = useContext(TableModeClass);
  // The panel goes to the page body (Codex on #527): inside the left column's scroll box it was clipped
  // to the column's width. It is placed under its button, and follows it on resize and scroll.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = box.current?.getBoundingClientRect();
      const el = panel.current;
      if (!b || !el) return;
      // Open downward when it fits, else upward from the button (Off script! sits low in the column).
      const below = window.innerHeight - b.bottom - 14;
      const above = b.top - 14;
      const up = el.scrollHeight > below && above > below;
      el.style.maxHeight = `${Math.max(160, Math.min(640, up ? above : below))}px`;
      el.style.top = up ? "" : `${Math.round(b.bottom + 6)}px`;
      el.style.bottom = up ? `${Math.round(window.innerHeight - b.top + 6)}px` : "";
      if (align === "right") el.style.right = `${Math.max(8, Math.round(window.innerWidth - b.right))}px`;
      else el.style.left = `${Math.max(8, Math.round(b.left))}px`;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, align]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      // The Run viewer and dialogs opened from inside the panel live outside it: leave those alone.
      const t = e.target as HTMLElement;
      if (!box.current?.contains(t) && !panel.current?.contains(t) && !t.closest("[role=dialog]")) onOpenChange(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onOpenChange(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open, onOpenChange]);
  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className={`inline-flex min-h-9 w-full shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm font-semibold ${open ? "border-accent bg-accent-soft text-accent" : soft ? "border-transparent bg-surface-2 hover:bg-border" : "border-border bg-surface hover:bg-surface-2"}`}
      >
        {icon}
        {label}
      </button>
      {/* keepMounted: the panel stays in the page, hidden, so its contents never remount. */}
      {(open || keepMounted) &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panel}
            hidden={!open}
            data-popover={typeof label === "string" ? label : undefined}
            className={`fixed z-30 ${modeClass} text-text ${open ? "flex" : "hidden"} flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface p-4 shadow-lg`}
            style={{ width: `min(${width}, calc(100vw - 1rem))` }}
          >
            {children}
          </div>,
          document.body,
        )}
    </div>
  );
}

/** The party down the left column: AC, passive Perception, and HP once a fight has them. */
export function PartyList({ pcs, combat }: { pcs: CockpitProps["story"]; combat: CombatState }) {
  if (!pcs.length) return null;
  return (
    <section aria-labelledby="party-h" className="flex flex-col">
      <h2 id="party-h" className="eyebrow mb-1">
        Party
      </h2>
      <ul className="flex flex-col text-sm">
        {pcs.map((p) => {
          const c = combat.combatants.find((x) => x.entityId === p.id);
          return (
            <li key={p.id} className="flex items-center gap-2 border-t border-border py-1.5 first:border-t-0">
              <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
              <span className="flex shrink-0 gap-2 font-mono text-xs whitespace-nowrap text-muted">
                {p.fields.ac && <span title="Armor class">AC {p.fields.ac}</span>}
                {p.fields.passive && <span title="Passive Perception">PP {p.fields.passive}</span>}
                {c && <span className={c.hp <= 0 ? "text-bad" : c.hp / c.hpMax <= 0.5 ? "text-warn" : "text-text"}>{c.hp}/{c.hpMax}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One part of the Up next column. Opens by default; the DM can fold what they don't need tonight. */
export function NextPart({ title, hint, children, open = true, tone }: { title: string; hint?: ReactNode; children: ReactNode; open?: boolean; tone?: "dm" | "stall" }) {
  const ring = tone === "dm" ? "border-dm-only-line" : tone === "stall" ? "border-dashed border-warn/60" : "border-transparent";
  return (
    <details open={open} className={`next-tray group rounded-xl border ${ring}`} data-panel={title}>
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3.5 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-muted transition-transform group-open:rotate-90">▸</span>
        <span className="flex-1">{title}</span>
        {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
      </summary>
      <div className="flex flex-col gap-3 px-3.5 pb-3.5">{children}</div>
    </details>
  );
}

/** Combat opens over the whole Run page and closes when the fight is over (Carter's note on #464). */
export function CombatOverlay({ round, onClose, onEnd, children, aside }: { round: number; onClose: () => void; onEnd: () => void; children: ReactNode; aside?: ReactNode }) {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="combat-h" className="fixed inset-0 z-[35] flex flex-col bg-bg" data-testid="combat-screen">
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-4 py-2.5 sm:px-6">
        <h2 id="combat-h" className="font-display text-xl font-semibold">
          Combat{round > 0 ? ` · round ${round}` : ""}
        </h2>
        <span className="flex-1" />
        <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-md border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-2">
          Back to the guide
        </button>
        <button type="button" onClick={onEnd} className="inline-flex min-h-10 items-center rounded-md bg-bad px-3 text-sm font-semibold text-white hover:opacity-90">
          End combat
        </button>
      </div>
      <div className={`min-h-0 flex-1 ${aside ? "grid grid-cols-[minmax(0,1fr)_26rem]" : "flex"}`}>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <div className="mx-auto flex max-w-6xl flex-col gap-4">{children}</div>
        </div>
        {/* Stat blocks and rules open here, beside the fight (a monster's name pins it). */}
        {aside && (
          <aside aria-label="Look up" className="min-h-0 overflow-y-auto overscroll-contain border-l border-border bg-surface p-4">
            {aside}
          </aside>
        )}
      </div>
    </div>
  );
}

/** Which quick checks and leads were told to the table this session, kept in this browser. One per NowHelp, shared by both lists. */
function useTold(sessionId: string) {
  const key = `dmtool:told:${sessionId}`;
  const [told, setTold] = useState<string[]>([]);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
      setTold(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      /* none yet */
    }
  }, [key]);
  const flip = (k: string) => {
    // Read what's saved first, so another list's ticks are never written over.
    let saved: string[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? "[]");
    } catch {
      /* none yet */
    }
    const base = [...new Set([...saved, ...told])];
    const next = base.includes(k) ? base.filter((x) => x !== k) : [...base, k];
    setTold(next);
    try {
      localStorage.setItem(key, JSON.stringify(next.slice(-300)));
    } catch {
      /* convenience only */
    }
  };
  return { told, flip };
}

function ToldButton({ done, onClick, label = "Told them" }: { done: boolean; onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-pressed={done} onClick={onClick} className={`self-start rounded-md border px-2.5 py-1 text-xs font-semibold ${done ? "border-good bg-good text-white" : "border-border bg-surface hover:border-accent"}`}>
      {done ? `✓ ${label}` : label}
    </button>
  );
}

/** Leads (#464): the ways this part points the players onward, each by its channel, ticked once given. */
type Told = { told: string[]; flip: (k: string) => void };

export function Leads({ leads, told, flip }: { leads: Lead[] } & Told) {
  return (
    <ul className="flex flex-col gap-2.5" aria-label="Leads">
      {leads.map((l) => {
        const done = told.includes(l.key);
        return (
          <li key={l.key} className={`flex flex-col gap-1.5 rounded-lg border border-border bg-bg p-2.5 ${done ? "opacity-60" : ""}`}>
            <p className="text-xs font-semibold">{l.channel}</p>
            <p className="font-display text-base leading-snug">{l.text}</p>
            <ToldButton done={done} onClick={() => flip(l.key)} label="Given" />
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Ready-to-say checks for the block in play (Carter's note on #464: "roll Perception, you find X").
 * Perception lists who notices without rolling. "Told them" ticks are kept on this device per session.
 */
export function QuickChecks({ checks, pcs, told, flip }: { checks: Check[]; pcs: { name: string; fields: Record<string, string> }[] } & Told) {
  return (
    <ul className="flex flex-col gap-2.5" aria-label="Quick checks">
      {checks.map((c) => {
        const done = told.includes(c.key);
        const who = c.skill === "Perception" ? passiveNoticers(c.dc, pcs) : [];
        return (
          <li key={c.key} className={`flex flex-col gap-1.5 rounded-lg border border-border bg-bg p-2.5 ${done ? "opacity-60" : ""}`}>
            <p className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold">
              <span>{c.skill === "Perception" ? `Passive Perception ${c.dc}` : `Ask for ${c.skill}, DC ${c.dc}`}</span>
              {c.spot && (
                <a href={`#spot-${c.spot.n}`} className="font-normal text-muted hover:text-text hover:underline">
                  ({c.spot.n}) {c.spot.name}
                </a>
              )}
            </p>
            <p className="font-display text-base leading-snug">
              {c.what && <b className="font-semibold">{c.what}: </b>}
              {c.say}
            </p>
            {c.skill === "Perception" && (
              <p className="text-xs text-muted">
                {who.length ? (
                  <>
                    Notice without rolling: <b className="text-accent">{who.join(", ")}</b>
                  </>
                ) : (
                  "Nobody's passive Perception is high enough: ask for a roll."
                )}
              </p>
            )}
            <ToldButton done={done} onClick={() => flip(c.key)} />
          </li>
        );
      })}
    </ul>
  );
}

/**
 * What helps right now (#464): quick checks, leads, and a push if the table stalls. The laptop guide
 * shows it in Up next; the phone shows it under the block card.
 */
export function NowHelp({ b, pcs, sessionId }: { b?: Pick<RunBlock, "id" | "fields"> | null; pcs: { name: string; fields: Record<string, string> }[]; sessionId: string }) {
  const told = useTold(sessionId);
  if (!b) return null;
  const checks = blockChecks(b);
  const leads = leadsIn(b.fields.leads ?? "", `${b.id}:lead`);
  const stall = plainLines(b.fields.stall ?? "");
  const tension = b.fields.tension?.trim();
  return (
    <>
      {checks.length > 0 && (
        <NextPart title="Quick checks" hint={`${checks.length} here`}>
          <QuickChecks checks={checks} pcs={pcs} {...told} />
        </NextPart>
      )}
      {leads.length > 0 && (
        <NextPart title="Leads" hint="how they find the way on">
          <Leads leads={leads} {...told} />
        </NextPart>
      )}
      {(stall.length > 0 || tension) && (
        <NextPart title="If things stall" tone="stall">
          {stall.length > 0 ? (
            <ul className="flex flex-col gap-1.5 text-sm" aria-label="If things stall">
              {stall.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">{tension}</p>
          )}
        </NextPart>
      )}
    </>
  );
}

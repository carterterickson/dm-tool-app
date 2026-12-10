"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { MentionTextarea, TypeBadge } from "@/features/lore/mention-textarea";
import { makeResolver } from "@/features/lore/resolver";
import type { SearchEntry } from "@/features/lore/search";
import { Markdown } from "@/lib/markdown";
import { ROLE_LABEL, ROLES, type Debrief, type DebriefEvent, type Proposal } from "./debrief";

export type DebriefApi = {
  save: (sessionId: string, d: Debrief) => Promise<unknown>;
  finish: (sessionId: string, d: Debrief) => Promise<unknown>;
};

const h2 = "eyebrow";
const box = "flex flex-col gap-3 rounded-lg border border-border bg-surface p-4";
const icon: Record<string, string> = { note: "·", moment: "★", reveal: "◆", improvised: "✦", combat: "⚔", thread: "↻", clue: "?", loot: "◇", roll: "⚄" };

/**
 * Post-session debrief (F-06.01). Everything is pre-filled from the table log;
 * Carter approves, edits or rejects, then finishes. Autosaves as he goes.
 */
export function DebriefForm({
  sessionId,
  worldId,
  initial,
  proposals,
  improvised,
  pcs,
  events,
  index,
  startLocationId,
  startDate,
  api,
}: {
  sessionId: string;
  worldId: string;
  initial: Debrief;
  proposals: Proposal[];
  improvised: { id: string; name: string; type: string }[];
  pcs: { id: string; name: string; fields: Record<string, string> }[];
  events: DebriefEvent[];
  index: SearchEntry[];
  startLocationId: string | null;
  startDate: string;
  api: DebriefApi;
}) {
  const [d, setD] = useState<Debrief>({
    ...initial,
    end_location_id: initial.end_location_id ?? startLocationId,
    end_date: initial.end_date || startDate,
  });
  const [status, setStatus] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [finishing, startFinish] = useTransition();
  const [seed, setSeed] = useState("");
  const [error, setError] = useState("");
  const first = useRef(true);
  const resolve = makeResolver(worldId, index);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      setStatus("saving");
      api.save(sessionId, d).then(
        () => setStatus("saved"),
        () => setStatus("error"),
      );
    }, 800);
    return () => clearTimeout(t);
  }, [d, sessionId, api]);

  const update = (fn: (x: Debrief) => void) => {
    const next = structuredClone(d);
    fn(next);
    setStatus("dirty");
    setD(next);
  };
  const decision = (p: Proposal) => d.decisions[p.entityId] ?? { status: "approved" as const };
  const approvedCount = proposals.filter((p) => decision(p).status !== "rejected").length;
  const addSeed = () => {
    if (!seed.trim()) return;
    update((x) => void x.seeds.push(seed.trim()));
    setSeed("");
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted" aria-live="polite">
        {status === "saved" ? "All changes saved" : status === "saving" ? "Saving…" : status === "error" ? "Couldn't save. Check your connection." : "Unsaved changes"}
      </p>

      <details className={box}>
        <summary className="cursor-pointer text-sm font-medium">Session log ({events.length} entries)</summary>
        <ul className="flex flex-col gap-1 text-sm">
          {events.map((e) => (
            <li key={e.id} className="flex gap-2">
              <span className="w-4 shrink-0 text-center text-muted" title={e.kind}>{icon[e.kind] ?? "·"}</span>
              <Markdown text={e.text} resolve={resolve} className="min-w-0 flex-1" />
            </li>
          ))}
        </ul>
      </details>

      <section className={box} aria-labelledby="who">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="who" className={h2}>Who and what showed up</h2>
          <span className="text-xs text-muted">{approvedCount} of {proposals.length} will be added to their history</span>
        </div>
        {proposals.length === 0 && <p className="text-sm text-muted">Nothing linked in the log. Mention people and places with @ in Run screen notes and they show up here.</p>}
        <ul className="flex flex-col divide-y divide-border">
          {proposals.map((p) => {
            const dec = decision(p);
            const off = dec.status === "rejected";
            return (
              <li key={p.entityId} className={`flex flex-col gap-2 py-2 sm:flex-row sm:items-center ${off ? "opacity-50" : ""}`}>
                <div className="flex min-w-0 items-center gap-2 sm:w-56">
                  <TypeBadge type={p.type} />
                  <Link href={`/w/${worldId}/lore/${p.entityId}`} className={`truncate font-medium hover:underline ${off ? "line-through" : ""}`}>{p.name}</Link>
                </div>
                <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                  <label className="sr-only" htmlFor={`role-${p.entityId}`}>Role of {p.name}</label>
                  <select
                    id={`role-${p.entityId}`}
                    value={dec.role ?? p.role}
                    disabled={off}
                    onChange={(e) => update((x) => void (x.decisions[p.entityId] = { ...dec, status: "approved", role: e.target.value as Proposal["role"] }))}
                    className={`${input} shrink-0 sm:w-36`}
                  >
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                  <label className="sr-only" htmlFor={`note-${p.entityId}`}>Note for {p.name}</label>
                  <input
                    id={`note-${p.entityId}`}
                    value={dec.note ?? p.note}
                    disabled={off}
                    maxLength={300}
                    placeholder="One line: what happened with them"
                    onChange={(e) => update((x) => void (x.decisions[p.entityId] = { ...dec, status: "approved", note: e.target.value }))}
                    className={`${input} min-w-0 flex-1`}
                  />
                </div>
                <button
                  type="button"
                  aria-pressed={!off}
                  onClick={() => update((x) => void (x.decisions[p.entityId] = { ...dec, status: off ? "approved" : "rejected" }))}
                  className={`${buttonQuiet} min-h-11 w-full shrink-0 sm:w-24`}
                >
                  {off ? "Add back" : "Skip"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {improvised.length > 0 && (
        <section className={box} aria-labelledby="improv">
          <h2 id="improv" className={h2}>Made up at the table</h2>
          <ul className="flex flex-col gap-2">
            {improvised.map((e) => {
              const choice = d.improvised[e.id] ?? "keep";
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-2">
                  <TypeBadge type={e.type} />
                  <Link href={`/w/${worldId}/lore/${e.id}/edit`} className="flex-1 font-medium hover:underline">{e.name}</Link>
                  <div role="group" aria-label={`Keep or discard ${e.name}`} className="flex overflow-hidden rounded-md border border-border">
                    {(["keep", "discard"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={choice === c}
                        onClick={() => update((x) => void (x.improvised[e.id] = c))}
                        className={`min-h-11 px-4 text-sm ${choice === c ? (c === "keep" ? "bg-accent text-accent-text" : "bg-surface-2 font-medium") : "bg-surface text-muted"}`}
                      >
                        {c === "keep" ? "Make canon" : "Discard"}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className={box} aria-labelledby="spot">
          <h2 id="spot" className={h2}>Spotlight</h2>
          <p className="text-sm text-muted">Who had a big moment? Quiet players get a hook next time.</p>
          {pcs.length === 0 && <p className="text-sm text-muted">No PCs in this campaign yet.</p>}
          <ul className="grid grid-cols-2 gap-2">
            {pcs.map((p) => (
              <li key={p.id}>
                <label className="flex min-h-11 items-center gap-2 rounded-md bg-surface-2 px-3 text-sm">
                  <input type="checkbox" className="size-5 accent-[var(--color-accent)]" checked={!!d.spotlight[p.id]} onChange={(e) => update((x) => void (x.spotlight[p.id] = e.target.checked))} />
                  <span className="text-pc">{p.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section className={box} aria-labelledby="where">
          <h2 id="where" className={h2}>Where the party ended</h2>
          <label className="flex flex-col gap-1 text-sm">
            Place
            <select value={d.end_location_id ?? ""} onChange={(e) => update((x) => void (x.end_location_id = e.target.value || null))} className={input}>
              <option value="">(not set)</option>
              {index.filter((e) => e.type === "location").map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            In-world date
            <input value={d.end_date} maxLength={120} placeholder="4th of Frostfall" onChange={(e) => update((x) => void (x.end_date = e.target.value))} className={input} />
          </label>
        </section>
      </div>

      <section className={box} aria-labelledby="changes">
        <h2 id="changes" className={h2}>What changed in the world</h2>
        <MentionTextarea
          label="What changed in the world"
          value={d.world_changes}
          onChange={(v) => update((x) => void (x.world_changes = v))}
          index={index}
          worldId={worldId}
          rows={3}
          placeholder="The Tide Guild lost the docks. @Ysolde fled north."
        />
      </section>

      <section className={box} aria-labelledby="seeds">
        <h2 id="seeds" className={h2}>Next time</h2>
        <p className="text-sm text-muted">Ideas go straight to the top of the next prep sheet.</p>
        {d.seeds.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm">
            {d.seeds.map((s, i) => (
              <li key={i} className="flex items-center gap-2 rounded-md bg-surface-2 px-3 py-2">
                <span className="flex-1">{s}</span>
                <button type="button" aria-label={`Remove ${s}`} onClick={() => update((x) => void x.seeds.splice(i, 1))} className="min-h-9 px-2 text-muted hover:text-text">×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <label htmlFor="seed" className="sr-only">New idea for next time</label>
          <input
            id="seed"
            value={seed}
            maxLength={500}
            placeholder="Pell comes back with the map"
            onChange={(e) => setSeed(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSeed())}
            className={input}
          />
          <button type="button" onClick={addSeed} className={`${buttonQuiet} shrink-0`}>Add</button>
        </div>
      </section>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <button
          type="button"
          disabled={finishing}
          onClick={() =>
            startFinish(async () => {
              setError("");
              try {
                await api.finish(sessionId, d);
              } catch (e) {
                // A redirect is thrown as an error by Next; let it through.
                if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
                setError("Couldn't finish the debrief. Your answers are saved; try again.");
              }
            })
          }
          className={button}
        >
          {finishing ? "Saving…" : "Finish and write recap"}
        </button>
        <span className="text-sm text-muted">Adds {approvedCount} history entries and drafts the recap.</span>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { buttonQuiet, select } from "@/components/ui/styles";
import { createStub } from "@/features/lore/actions";
import { changeRenown } from "./actions";
import { MAX, MIN, appliedIds, applyChange, attitudeShift, parsePerks, perksAt, suggestions, tierOf, type Consequence, type Track } from "./renown";

type Target = { id: string; name: string; type: string; attitude?: string };

const TONE: Record<string, string> = { bad: "text-bad", warn: "text-warn", muted: "text-muted", good: "text-good", accent: "text-accent" };

/** Renown per faction and region (F-07.07): score, tier, perks, history and suggestions from consequences. */
export function RenownBoard({
  worldId,
  campaignId,
  tracks: initial,
  targets,
  consequences,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  tracks: Track[];
  targets: Target[];
  consequences: Consequence[];
  preview?: boolean;
}) {
  const [tracks, setTracks] = useState(initial);
  const [attitudes, setAttitudes] = useState<Record<string, string>>(() => Object.fromEntries(targets.filter((t) => t.attitude).map((t) => [t.id, t.attitude!])));
  const [shifted, setShifted] = useState("");
  const [adding, setAdding] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const name = (id?: string) => targets.find((t) => t.id === id)?.name ?? "Unknown";
  const untracked = targets.filter((t) => !tracks.some((x) => x.fields.toward === t.id));
  const ideas = suggestions(tracks, consequences);

  const change = (t: Track, by: number, note = "", consequenceId?: string) => {
    setError("");
    setShifted("");
    const before = Number(t.fields.score) || 0;
    const moved = (to: string | null) => {
      if (!to) return;
      const target = t.fields.toward;
      setAttitudes((a) => ({ ...a, [target]: to }));
      setShifted(`${name(target)} is now ${to} toward the party.`);
    };
    const local = () =>
      setTracks((all) =>
        all.map((x) => {
          if (x.id !== t.id) return x;
          if (by !== 0) return { ...x, fields: { ...x.fields, ...applyChange(x, by, note, consequenceId) } };
          const applied = appliedIds(x);
          if (consequenceId) applied.add(consequenceId);
          return { ...x, fields: { ...x.fields, applied: [...applied].join(",") } };
        }),
      );
    const canShift = by !== 0 && targets.some((x) => x.id === t.fields.toward && x.type === "faction");
    if (preview) {
      local();
      if (canShift) moved(attitudeShift(before, Math.max(MIN, Math.min(MAX, before + by)), attitudes[t.fields.toward]));
      return;
    }
    start(async () => {
      try {
        const res = await changeRenown({ trackId: t.id, by, note, consequenceId });
        // Use what was saved: another tab may have moved the score first.
        setTracks((all) => all.map((x) => (x.id === t.id ? { ...x, fields: res.fields } : x)));
        moved(res.attitude);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save it");
      }
    });
  };

  const add = () => {
    const target = targets.find((t) => t.id === adding);
    if (!target) return;
    const fields = { toward: target.id, score: "0" };
    const done = (id: string) => {
      setTracks((all) => [...all, { id, name: `Renown with ${target.name}`, fields }]);
      setAdding("");
    };
    if (preview) return done(`local-${target.id}`);
    start(async () => {
      try {
        const e = await createStub({ worldId, campaignId, type: "renown", name: `Renown with ${target.name}`, fields });
        done(e.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't add it");
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {ideas.length > 0 && (
        <ul aria-label="Suggested changes" className="flex flex-col gap-2 rounded-lg border border-accent bg-accent-soft p-3 text-sm">
          {ideas.map((s) => (
            <li key={`${s.track.id}-${s.consequence.id}`} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{s.consequence.name}</span>
                <span className="text-muted">
                  {" "}
                  → {name(s.track.fields.toward)} {s.by > 0 ? `+${s.by}` : s.by}
                </span>
              </span>
              <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending} onClick={() => change(s.track, s.by, s.consequence.name, s.consequence.id)}>
                Apply {s.by > 0 ? `+${s.by}` : s.by}
              </button>
              <button type="button" className="text-muted underline" disabled={pending} onClick={() => change(s.track, 0, "", s.consequence.id)}>
                Dismiss
              </button>
            </li>
          ))}
        </ul>
      )}

      {tracks.length === 0 && <p className="text-sm text-muted">No renown tracks yet. Add one for a faction or region the party deals with.</p>}
      <ul className="grid gap-3 md:grid-cols-2" aria-label="Renown">
        {tracks.map((t) => {
          const score = Number(t.fields.score) || 0;
          const tier = tierOf(score);
          const { active, next } = perksAt(score, parsePerks(t.fields.perks));
          const pct = ((score - MIN) / (MAX - MIN)) * 100;
          const log = (t.fields.log ?? "").split("\n").filter(Boolean);
          return (
            <li key={t.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3 text-sm">
              {/* Card header (pick A, #294): title + label left, standing right, a line under it. */}
              <div className="-mx-3 flex items-center justify-between gap-3 border-b border-border px-3 pb-2.5">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/w/${worldId}/lore/${t.fields.toward}`} className="text-base font-semibold hover:underline">
                    {name(t.fields.toward)}
                  </Link>
                  <span className="inline-flex items-center rounded border border-border px-1.5 py-0.5 text-xs font-medium text-muted">renown</span>
                </span>
                <span className={`font-medium ${TONE[tier.tone]}`} data-testid="renown-tier">
                  {tier.label} <span className="font-mono">{score > 0 ? `+${score}` : score}</span>
                </span>
              </div>
              <div className="relative h-2 rounded-full bg-surface-2" aria-hidden>
                <div className="absolute top-0 left-1/2 h-2 w-px bg-border" />
                <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" style={{ left: `${pct}%` }} />
              </div>
              {attitudes[t.fields.toward] && (
                <p className="text-xs text-muted" data-testid="renown-attitude">
                  Attitude: <span className="font-medium text-text">{attitudes[t.fields.toward]}</span>
                </p>
              )}
              {active.length > 0 && (
                <ul className="flex flex-col gap-0.5">
                  {active.map((p, i) => (
                    <li key={i} className={p.at < 0 ? "text-bad" : "text-good"}>
                      {p.at < 0 ? "✗" : "✓"} {p.text}
                    </li>
                  ))}
                </ul>
              )}
              {next && (
                <p className="text-muted">
                  At {next.at}: {next.text}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button type="button" aria-label={`Lower renown with ${name(t.fields.toward)}`} className={`${buttonQuiet} min-h-9 px-3`} disabled={pending || score <= MIN} onClick={() => change(t, -1)}>
                  −1
                </button>
                <button type="button" aria-label={`Raise renown with ${name(t.fields.toward)}`} className={`${buttonQuiet} min-h-9 px-3`} disabled={pending || score >= MAX} onClick={() => change(t, 1)}>
                  +1
                </button>
                {!preview && !t.id.startsWith("local-") && (
                  <Link href={`/w/${worldId}/lore/${t.id}/edit`} className="ml-auto text-xs text-muted underline">
                    Perks
                  </Link>
                )}
              </div>
              {log.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-xs text-muted">History ({log.length})</summary>
                  <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted">
                    {log.slice(0, 10).map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>

      {untracked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="renown-add">
            Track renown with
          </label>
          <select id="renown-add" className={`${select} min-h-9 w-auto`} value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">Track renown with…</option>
            {untracked.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.type === "faction" ? "faction" : "region"})
              </option>
            ))}
          </select>
          <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={!adding || pending} onClick={add}>
            Add track
          </button>
        </div>
      )}
      {shifted && (
        <p role="status" className="rounded-lg border border-accent bg-accent-soft p-2 text-sm">
          {shifted}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Party renown on the prep page: each track's tier, score and the target's attitude, with
 * one-step raise and lower buttons that save like the full board. Shown even with no tracks,
 * so the DM can find where to start one.
 */
export function RenownStrip({
  worldId,
  campaignId,
  tracks: initial,
  names,
  attitudes: initialAttitudes = {},
  pending,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  tracks: Track[];
  names: Record<string, string>;
  attitudes?: Record<string, string>;
  pending: number;
  preview?: boolean;
}) {
  const [tracks, setTracks] = useState(initial);
  const [attitudes, setAttitudes] = useState(initialAttitudes);
  const [busy, setBusy] = useState("");
  const [shifted, setShifted] = useState("");
  const [error, setError] = useState("");
  const [, start] = useTransition();
  const all = `/w/${worldId}/c/${campaignId}/world/trackers#renown-h`;
  const name = (t: Track) => names[t.fields.toward] ?? "Unknown";

  const change = (t: Track, by: number) => {
    setError("");
    setShifted("");
    const moved = (to: string | null) => {
      if (!to) return;
      setAttitudes((a) => ({ ...a, [t.fields.toward]: to }));
      setShifted(`${name(t)} is now ${to} toward the party.`);
    };
    if (preview) {
      const before = Number(t.fields.score) || 0;
      setTracks((list) => list.map((x) => (x.id === t.id ? { ...x, fields: { ...x.fields, ...applyChange(x, by, "") } } : x)));
      if (t.fields.toward in attitudes) moved(attitudeShift(before, Math.max(MIN, Math.min(MAX, before + by)), attitudes[t.fields.toward]));
      return;
    }
    setBusy(t.id);
    start(async () => {
      try {
        const res = await changeRenown({ trackId: t.id, by });
        setTracks((list) => list.map((x) => (x.id === t.id ? { ...x, fields: res.fields } : x)));
        moved(res.attitude);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save it");
      } finally {
        setBusy("");
      }
    });
  };

  return (
    <section aria-labelledby="renown-strip-h" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="renown-strip-h" className="eyebrow">
          Party renown
        </h2>
        <Link href={all} className="shrink-0 text-xs text-muted hover:underline">
          {pending ? `${pending} suggested ${pending === 1 ? "change" : "changes"}` : "All renown"}
        </Link>
      </div>
      {tracks.length === 0 ? (
        <p className="text-sm text-muted">
          No factions tracked yet.{" "}
          <Link href={all} className="text-text underline">
            Track one
          </Link>{" "}
          to see how they see the party.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Renown">
          {tracks.map((t) => {
            const score = Number(t.fields.score) || 0;
            const tier = tierOf(score);
            const { active } = perksAt(score, parsePerks(t.fields.perks));
            const attitude = attitudes[t.fields.toward];
            const who = name(t);
            return (
              <li key={t.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-sm leading-tight" title={who}>
                  <span className="block truncate font-medium">{who}</span>
                  <span className="block truncate text-xs">
                    <span className={TONE[tier.tone]} data-testid="renown-tier">
                      {tier.label} <span className="font-mono">{score > 0 ? `+${score}` : score}</span>
                    </span>
                    {attitude && (
                      <span className="text-muted" data-testid="renown-attitude">
                        {" "}
                        · {attitude}
                      </span>
                    )}
                    {active.length > 0 && <span className="text-muted"> · {active.map((p) => p.text).join("; ")}</span>}
                  </span>
                </span>
                <span className="flex shrink-0 gap-1">
                  <button type="button" aria-label={`Lower renown with ${who}`} className="min-h-9 min-w-9 rounded-md border border-border text-sm text-muted hover:text-text disabled:opacity-50" disabled={!!busy || score <= MIN} onClick={() => change(t, -1)}>
                    −1
                  </button>
                  <button type="button" aria-label={`Raise renown with ${who}`} className="min-h-9 min-w-9 rounded-md border border-border text-sm text-muted hover:text-text disabled:opacity-50" disabled={!!busy || score >= MAX} onClick={() => change(t, 1)}>
                    +1
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted empty:hidden" aria-live="polite">
        {busy ? "Saving…" : shifted}
      </p>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </section>
  );
}

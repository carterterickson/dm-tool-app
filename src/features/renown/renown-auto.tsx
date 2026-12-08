"use client";

import { useEffect, useState, useTransition } from "react";
import { select } from "@/components/ui/styles";
import { autoRenown, settleAutoRenown } from "./auto";
import { autoLine, netOf, tierOf, type AutoRenown } from "./renown";

type Api = { run: typeof autoRenown; settle: typeof settleAutoRenown };
const real: Api = { run: autoRenown, settle: settleAutoRenown };
/** A little past the server's 3-minute stale mark, so a cut-off run gets picked up again. */
const RETRY_MS = 3.5 * 60_000;

/**
 * Party renown, managed for you (Carter's pick A, Dec 7). On the After page it runs once for the
 * session; everywhere it lists each change with why, and Undo or Change.
 */
export function RenownAuto({ sessionId, initial, scores, runNow = false, worldHref, api = real }: { sessionId: string; initial: AutoRenown | null; scores: Record<string, number>; runNow?: boolean; worldHref?: string; api?: Api }) {
  const [rec, setRec] = useState(initial);
  const [score, setScore] = useState(scores);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => {
    // Run when there's no record yet, or one left "running" (the server resumes it once it's stale).
    if (!runNow || (initial && initial.state !== "running")) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    const go = () =>
      start(async () => {
        try {
          const r = await api.run(sessionId);
          setRec(r.rec);
          setScore(r.scores);
          if (r.rec?.state === "running" && ++tries < 3) retry = setTimeout(go, RETRY_MS);
        } catch {
          setError("Couldn't update renown. It will try again next time you open this page.");
        }
      });
    go();
    return () => clearTimeout(retry);
  }, [runNow, initial, sessionId, api]);

  const settle = (changeId: string, to: number) =>
    start(async () => {
      setError("");
      try {
        const r = await api.settle({ sessionId, changeId, to });
        setScore(r.scores);
        setRec(r.rec);
        setEditing(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save that.");
      }
    });

  if (!rec && !busy && !error) return null;
  return (
    <section aria-label="Renown changes" className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Renown{rec ? ` after session ${rec.session}` : ""}</h2>
        {worldHref && (
          <a href={worldHref} className="text-sm font-medium text-accent underline-offset-2 hover:underline">
            All renown
          </a>
        )}
      </div>
      {busy && !rec?.changes.length && <p className="text-sm text-muted">Reading what happened tonight…</p>}
      {rec && !busy && rec.changes.length === 0 && <p className="text-sm text-muted">No faction&rsquo;s view of the party changed.</p>}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {rec && rec.changes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rec.changes.map((c) => {
            const now = score[c.trackId];
            const net = netOf(c);
            return (
              <li key={c.id} aria-label={c.name} className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{c.name}</span>
                  {now !== undefined && (
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium">
                      {now > 0 ? "+" : ""}
                      {now} · {tierOf(now).label.toLowerCase()}
                    </span>
                  )}
                </div>
                <p className={`text-sm ${c.state === "undone" ? "text-muted line-through" : ""}`}>
                  {autoLine(c, rec.session)} · <span className="text-muted">{c.why}</span>
                </p>
                {editing === c.id ? (
                  <div className="flex items-center gap-2">
                    <select aria-label={`Change ${c.name}`} defaultValue={net} onChange={(e) => settle(c.id, Number(e.target.value))} disabled={busy} className={`${select} w-auto`}>
                      {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
                        <option key={n} value={n}>
                          {n > 0 ? `+${n}` : n === 0 ? "No change" : n}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={() => setEditing(null)} className="min-h-9 px-2 text-sm text-muted hover:underline">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-3 text-sm">
                    {c.state === "undone" ? (
                      <button type="button" disabled={busy} onClick={() => settle(c.id, c.by)} className="min-h-9 font-medium text-accent hover:underline">
                        Redo
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => settle(c.id, 0)} className="min-h-9 font-medium text-accent hover:underline">
                        Undo
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => setEditing(c.id)} className="min-h-9 text-muted hover:text-text hover:underline">
                      Change…
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

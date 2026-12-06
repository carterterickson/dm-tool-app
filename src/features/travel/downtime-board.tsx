"use client";

import { useState, useTransition } from "react";
import { button, buttonQuiet, input, select } from "@/components/ui/styles";
import { createStub } from "@/features/lore/actions";
import { AdvanceAndPrompt } from "./advance-prompt";
import { ACTIVITIES, TIER_LABEL, downtimeByPc, rollDowntime, type DowntimeRoll, type DowntimeRow } from "./travel";

type Pc = { id: string; name: string };

/** Downtime per PC with a quick d20 result (T-04.08.02). */
export function DowntimeBoard({
  worldId,
  campaignId,
  pcs,
  rows,
  nextSession,
  calendarId,
  worldTurnHref,
  preview = false,
}: {
  worldId: string;
  campaignId?: string;
  pcs: Pc[];
  rows: DowntimeRow[];
  nextSession?: number;
  calendarId?: string;
  worldTurnHref?: string;
  preview?: boolean;
}) {
  const [local, setLocal] = useState<DowntimeRow[]>([]);
  const [pc, setPc] = useState(pcs[0]?.id ?? "");
  const [activity, setActivity] = useState<string>("craft");
  const [days, setDays] = useState("5");
  const [bonus, setBonus] = useState("3");
  const [cost, setCost] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<DowntimeRoll | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const act = ACTIVITIES.find((a) => a.key === activity) ?? ACTIVITIES[0];
  const all = [...local, ...rows];
  const byPc = downtimeByPc(all);
  const pcName = (id: string) => pcs.find((p) => p.id === id)?.name ?? "Party";
  // The calendar moves by the longest downtime logged in this sitting.
  const longest = Math.max(0, ...local.map((r) => Number(r.fields.days) || 0));

  const log = () => {
    if (!pc || !campaignId) return;
    const text = [result ? `${TIER_LABEL[result.tier]} (d20 ${result.roll} + ${Number(bonus) || 0} = ${result.total}). ${result.text}` : "", note.trim()].filter(Boolean).join(" ");
    const fields: Record<string, string> = { pc, activity, days: String(Math.max(0, Number(days) || 0)), cost, result: text, session: nextSession ? String(nextSession) : "" };
    const nameText = `${pcName(pc)}: ${act.label.toLowerCase()}`;
    setError("");
    const done = (id: string) => {
      setLocal((l) => [{ id, name: nameText, fields, campaign_id: campaignId }, ...l]);
      setResult(null);
      setNote("");
      setCost("");
    };
    if (preview) {
      done(`local:${Date.now()}`);
      return;
    }
    start(async () => {
      try {
        const e = await createStub({ worldId, campaignId, type: "downtime", name: nameText, summary: text.slice(0, 500), fields });
        done(e.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't log it");
      }
    });
  };

  if (!campaignId) return <p className="text-sm text-muted">Pick a campaign to log downtime.</p>;
  if (!pcs.length) return <p className="text-sm text-muted">Add the party’s characters first. Downtime is logged per character.</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Character
            <select className={select} value={pc} onChange={(e) => setPc(e.target.value)}>
              {pcs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Activity
            <select
              className={select}
              value={activity}
              onChange={(e) => {
                setActivity(e.target.value);
                setResult(null);
              }}
            >
              {ACTIVITIES.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Days
            <input className={input} type="number" min={0} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Check bonus
            <input className={input} type="number" inputMode="numeric" value={bonus} onChange={(e) => setBonus(e.target.value)} />
          </label>
        </div>
        <p className="text-sm text-muted">{act.hint}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Cost
            <input className={input} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="50 gp" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Note
            <input className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What they made, who they met" />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`${buttonQuiet} min-h-9 px-3`} onClick={() => setResult(rollDowntime(activity, Number(bonus) || 0, Math.random))}>
            Roll d20 + {Number(bonus) || 0}
          </button>
          <button type="button" className={`${button} min-h-9 px-3`} disabled={pending} onClick={log}>
            Log downtime
          </button>
        </div>
        {result && (
          <p aria-live="polite" className="rounded-md bg-accent-soft px-3 py-2" data-testid="downtime-result">
            <span className="font-medium">{TIER_LABEL[result.tier]}</span> <span className="font-mono text-sm text-muted">d20 {result.roll} → {result.total}</span>
            <br />
            {result.text}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
      </div>

      {byPc.size > 0 && (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Downtime by character">
          {[...byPc].map(([id, v]) => (
            <li key={id || "party"} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
              <p className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{pcName(id)}</span>
                <span className="text-sm text-muted">{v.days} days in all</span>
              </p>
              <ul className="flex flex-col gap-1.5 text-sm">
                {v.rows.map((r) => (
                  <li key={r.id}>
                    <span className="font-medium">{ACTIVITIES.find((a) => a.key === r.fields.activity)?.label ?? "Downtime"}</span>
                    <span className="text-muted">
                      {" "}
                      · {r.fields.days || 0} days{r.fields.session ? ` · session ${r.fields.session}` : ""}
                      {r.fields.cost ? ` · ${r.fields.cost}` : ""}
                    </span>
                    {r.fields.result && <span className="block text-muted">{r.fields.result}</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <AdvanceAndPrompt
        worldId={worldId}
        calendarId={calendarId}
        days={longest}
        label={`Downtime over: move the calendar ${longest} days`}
        worldTurnHref={worldTurnHref}
        preview={preview}
      />
    </div>
  );
}

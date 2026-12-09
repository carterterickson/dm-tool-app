"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { DM_STATUS_LABEL, kindLabel, STATUS_LABEL, type ModelStatus } from "./catalog";
import { moveModelRequest } from "./actions";
import type { ModelRequest } from "./data";
import { generateManyWithTripo } from "./tripo-actions";
import { TRIPO_PRESETS, type TripoPreset } from "./tripo-prompt";
import type { TripoAccount } from "./tripo/data";
import { presetInfo, type AnyPreset } from "./services";
import { PRESET_KEYS, TripoConnect, TripoNotice, useTripoPoll } from "./tripo-ui";

export type QueueTripo = {
  account: TripoAccount;
  /** Requests with a try out at Tripo now: what it's doing, its progress, and the quality picked. */
  working: Record<string, { label: string; progress: number | null; preset: AnyPreset }>;
  /** Requests whose newest try failed, with Tripo's reason. */
  failed: Record<string, string>;
};

type Group = { key: string; title: string; statuses: ModelStatus[]; empty?: string; hint?: string };

const GROUPS: Group[] = [
  { key: "waiting", title: "Waiting for you", statuses: ["waiting"], empty: "Nothing waiting. Players' requests land here." },
  { key: "progress", title: "In progress", statuses: ["approved", "building"], hint: "Out at Tripo. Leave this page open and each one comes back on its own." },
  { key: "build", title: "Build list", statuses: ["approved", "building"], empty: "Approve a request and it joins the build list, in order." },
  { key: "changes", title: "Changes asked", statuses: ["changes"] },
  { key: "done", title: "Done", statuses: ["done"] },
  { key: "declined", title: "Not this time", statuses: ["declined"] },
];

const tone: Record<ModelStatus, string> = {
  waiting: "bg-warn/15 text-warn",
  changes: "bg-surface-2 text-muted",
  approved: "bg-accent-soft text-accent",
  building: "bg-accent text-accent-text",
  done: "bg-good/15 text-good",
  declined: "bg-surface-2 text-muted",
};

export function StatusChip({ status, dm = false }: { status: ModelStatus; dm?: boolean }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold ${tone[status]}`}>{(dm ? DM_STATUS_LABEL : STATUS_LABEL)[status]}</span>;
}

/** The DM's 3D models tab: waiting first, then the build list in order, then the rest. */
export function ModelQueue({ worldId, rows, tripo }: { worldId: string; rows: ModelRequest[]; tripo: QueueTripo }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<Record<string, AnyPreset>>({});
  const [error, setError] = useState("");
  const pollError = useTripoPoll(worldId, Object.keys(tripo.working).length > 0);
  const canTripo = tripo.account.ready && tripo.account.connected;
  // Pictures go to Rapid Assets; 3D models on the build list still go to Tripo.
  const canTick = (r: ModelRequest) => (r.medium === "picture" ? tripo.account.ready && tripo.account.rapid.connected : canTripo);
  const ticked = Object.entries(picked);
  const total = ticked.reduce((n, [, p]) => n + presetInfo(p).credits, 0);
  const send = () =>
    start(async () => {
      setError("");
      const r = await generateManyWithTripo({ worldId, items: ticked.map(([requestId, preset]) => ({ requestId, preset })) });
      if (!r.ok) return setError(r.error);
      setPicked({});
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-6">
      <TripoNotice />
      {tripo.account.ready && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
          <span>
            This month: Rapid Assets <b className="tabular-nums">{tripo.account.rapid.monthCredits.toLocaleString()}</b> · Tripo <b className="tabular-nums">{tripo.account.monthCredits.toLocaleString()}</b> credits ·{" "}
            <Link href={`/w/${worldId}/assets/models/tripo`} className="text-accent hover:underline">
              Log
            </Link>
          </span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <TripoConnect account={tripo.account} compact service="rapid" />
            <TripoConnect account={tripo.account} compact />
          </span>
        </div>
      )}
      {GROUPS.map((g) => {
        const out = (r: ModelRequest) => !!tripo.working[r.id];
        const list = rows.filter((r) => g.statuses.includes(r.status) && (g.key === "progress" ? out(r) : g.key === "build" ? !out(r) : true));
        if (!list.length && !g.empty) return null;
        const ordered = g.key === "build";
        return (
          <section key={g.key} aria-labelledby={`g-${g.key}`} className="flex flex-col gap-2">
            <h2 id={`g-${g.key}`} className="text-base font-semibold">
              {g.title} <span className="font-normal text-muted">{list.length || ""}</span>
            </h2>
            {g.hint && <p className="-mt-1 text-sm text-muted">{g.hint}</p>}
            {!list.length ? (
              <p className="text-sm text-muted">{g.empty}</p>
            ) : (
              <ol className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
                {list.map((r, i) => {
                  const w = tripo.working[r.id];
                  const fail = ordered ? tripo.failed[r.id] : undefined;
                  return (
                    <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-3 py-2 first:border-t-0 sm:flex-nowrap">
                      {ordered && canTick(r) && (
                        <input
                          type="checkbox"
                          aria-label={r.medium === "picture" ? `Make the picture of ${r.name}` : `Generate ${r.name} with Tripo`}
                          checked={!!picked[r.id]}
                          onChange={(e) =>
                            setPicked((p) => {
                              const n = { ...p };
                              if (e.target.checked) n[r.id] = r.medium === "picture" ? "picture" : "good";
                              else delete n[r.id];
                              return n;
                            })
                          }
                          className="size-5 shrink-0 accent-[var(--accent)]"
                        />
                      )}
                      {ordered && <span className="w-5 shrink-0 text-right text-sm text-muted tabular-nums">{i + 1}</span>}
                      {r.renderUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed URL
                        <img src={r.renderUrl} alt="" className="size-10 shrink-0 rounded object-cover" />
                      ) : (
                        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded bg-surface-2 text-muted">
                          ◇
                        </span>
                      )}
                      <Link href={`/w/${worldId}/assets/models/${r.id}`} className="flex min-w-40 flex-1 flex-col hover:underline">
                        <span className="truncate font-medium">{r.name}</span>
                        <span className="truncate text-xs text-muted">
                          {r.medium === "picture" ? "Picture" : kindLabel(r.kind)} · {r.campaign_id ? r.author_name : "You"}
                          {w ? ` · ${presetInfo(w.preset).label}` : ""}
                        </span>
                        {fail && (
                          <span className="whitespace-normal text-xs text-bad">
                            Last try failed: {fail}
                          </span>
                        )}
                      </Link>
                      {w ? (
                        <span className="flex w-full shrink-0 flex-col gap-1 text-xs font-semibold text-accent sm:w-40">
                          <span>
                            {w.label}
                            {w.progress != null ? ` · ${w.progress}%` : ""}
                          </span>
                          <span className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={`${r.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={w.progress ?? 0}>
                            <span className="block h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.max(4, w.progress ?? 0)}%` }} />
                          </span>
                        </span>
                      ) : (
                        <StatusChip status={r.status} dm />
                      )}
                      {picked[r.id] === "picture" && <span className="shrink-0 text-xs text-muted">Picture · about {presetInfo("picture").credits}</span>}
                      {picked[r.id] && picked[r.id] !== "picture" && (
                        <select
                          aria-label={`Quality for ${r.name}`}
                          value={picked[r.id]}
                          onChange={(e) => setPicked((p) => ({ ...p, [r.id]: e.target.value as TripoPreset }))}
                          className="min-h-11 shrink-0 rounded-md border border-border bg-surface px-2 text-sm sm:min-h-8"
                        >
                          {PRESET_KEYS.map((k) => (
                            <option key={k} value={k}>
                              {TRIPO_PRESETS[k].label} · {TRIPO_PRESETS[k].credits}
                            </option>
                          ))}
                        </select>
                      )}
                      {ordered && (
                        <span className="flex shrink-0 gap-1">
                          <button type="button" disabled={pending || i === 0} aria-label={`Move ${r.name} up`} onClick={() => start(() => moveModelRequest({ id: r.id, dir: -1 }))} className="min-h-11 min-w-9 rounded-md border border-border text-sm disabled:opacity-40 sm:min-h-8">
                            ↑
                          </button>
                          <button type="button" disabled={pending || i === list.length - 1} aria-label={`Move ${r.name} down`} onClick={() => start(() => moveModelRequest({ id: r.id, dir: 1 }))} className="min-h-11 min-w-9 rounded-md border border-border text-sm disabled:opacity-40 sm:min-h-8">
                            ↓
                          </button>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}
      {ticked.length > 0 && (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent bg-surface px-3 py-2 shadow-lg">
          <span className="text-sm">
            {ticked.length} ticked · <b className="tabular-nums">{total}</b> credits · sent one at a time
          </span>
          <span className="flex gap-2">
            <button type="button" className={buttonQuiet} onClick={() => setPicked({})}>
              Clear
            </button>
            <button type="button" className={button} disabled={pending} onClick={send}>
              {pending ? "Sending…" : ticked.every(([, p]) => p !== "picture") ? `Generate ${ticked.length} with Tripo · ${total}` : `Generate ${ticked.length} · about ${total} credits`}
            </button>
          </span>
        </div>
      )}
      {(error || pollError) && (
        <p role="alert" className="text-sm text-bad">
          {error || pollError}
        </p>
      )}
    </div>
  );
}

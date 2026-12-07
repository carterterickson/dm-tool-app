"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { button, buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import { typeDef } from "@/features/lore/registry";
import { counts, inboxOrder, PITCH_TYPES, SOURCE_LABEL, STATUS_LABEL, type Filter, type Proposal } from "./proposals";
import { EmptyState } from "@/components/ui/empty-state";

type Verdict = "approved" | "belief" | "rejected" | "changes";
type Actions = {
  decide: (p: { worldId: string; campaignId: string; id: string; verdict: Verdict; comment?: string; name?: string; type?: string; body?: string }) => Promise<unknown>;
  approveMany: (p: { worldId: string; campaignId: string; ids: string[] }) => Promise<unknown>;
};

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "player", label: "Players" },
  { key: "transcript", label: "Transcript" },
  { key: "ai", label: "Assistant" },
];

/** "Lore note" becomes "lore note"; "NPC" stays "NPC". */
const lower = (l: string) => l.split(" ").map((w) => (w === w.toUpperCase() ? w : w.toLowerCase())).join(" ");
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save it");
const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * Approval inbox (F-06.05): every proposed change with its source, shown as what it adds.
 * Approve, approve as rumor, edit first, ask for changes, or reject. Several can be approved at once.
 */
export function ApprovalInbox({
  worldId,
  campaignId,
  proposals: initial,
  actions,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  proposals: Proposal[];
  actions: Actions;
  preview?: boolean;
}) {
  const [list, setList] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const { open, done } = inboxOrder(list, filter);
  const n = counts(list);
  const base = { worldId, campaignId };

  const mark = (id: string, patch: Partial<Proposal>) => setList((all) => all.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const bulk = () => {
    const ids = [...picked].filter((id) => open.some((p) => p.id === id));
    setError("");
    start(async () => {
      try {
        if (!preview) await actions.approveMany({ ...base, ids });
        for (const id of ids) mark(id, { status: "approved", decided_at: new Date().toISOString() });
        setPicked(new Set());
      } catch (e) {
        setError(errorText(e));
      }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by source">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`min-h-9 rounded-full border px-3 text-sm ${filter === f.key ? "border-accent bg-accent-soft text-text" : "border-border text-muted hover:bg-surface-2"}`}
          >
            {f.label}
            {n[f.key] > 0 && <span className="ml-1 font-mono text-xs">{n[f.key]}</span>}
          </button>
        ))}
        {picked.size > 0 && (
          <button type="button" className={`${button} ml-auto min-h-9`} disabled={pending} onClick={bulk}>
            Approve {picked.size} selected
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}

      {open.length === 0 && <EmptyState icon="inbox" title="Nothing waiting" hint="Players pitch lore from their portal under More, then Pitch lore." />}
      <ul className="flex flex-col gap-3" aria-label="Waiting">
        {open.map((p) => (
          <ProposalCard
            key={p.id}
            p={p}
            worldId={worldId}
            campaignId={campaignId}
            picked={picked.has(p.id)}
            onPick={(on) =>
              setPicked((s) => {
                const next = new Set(s);
                if (on) next.add(p.id);
                else next.delete(p.id);
                return next;
              })
            }
            onDecide={async (verdict, extra) => {
              const res = (preview ? { resultId: p.target_id ?? null } : await actions.decide({ ...base, id: p.id, verdict, ...extra })) as { resultId?: string | null } | undefined;
              const now = new Date().toISOString();
              mark(p.id, {
                status: verdict,
                decided_at: verdict === "changes" ? null : now,
                result_id: res?.resultId ?? null,
                ...(extra.name ? { name: extra.name } : {}),
                comments: extra.comment ? [...p.comments, { id: `c-${now}`, proposal_id: p.id, campaign_id: campaignId, author_id: null, author_name: "You", body: extra.comment, created_at: now }] : p.comments,
              });
            }}
          />
        ))}
      </ul>

      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-muted">Decided ({done.length})</summary>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {done.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-2">
                <span className="text-muted">{when(p.decided_at ?? p.updated_at)}</span>
                <span className="font-medium">{p.kind === "new" ? p.name : `Addition to ${p.targetName ?? "a page"}`}</span>
                <span className="text-muted">
                  {STATUS_LABEL[p.status]} · {p.source === "player" ? p.author_name : SOURCE_LABEL[p.source]}
                </span>
                {p.result_id && !p.result_id.startsWith("local") && (
                  <Link className="text-muted underline" href={`/w/${worldId}/lore/${p.result_id}`}>
                    Open
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ProposalCard({
  p,
  worldId,
  campaignId,
  picked,
  onPick,
  onDecide,
}: {
  p: Proposal;
  worldId: string;
  campaignId: string;
  picked: boolean;
  onPick: (on: boolean) => void;
  onDecide: (verdict: Verdict, extra: { comment?: string; name?: string; type?: string; body?: string }) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.name);
  const [type, setType] = useState(p.entity_type);
  const [body, setBody] = useState(p.body);
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const title = p.kind === "new" ? `New ${lower(typeDef(p.entity_type).label)}: ${p.name}` : `Add to ${p.targetName ?? "a page"}`;
  const who = p.source === "player" ? p.author_name : SOURCE_LABEL[p.source];

  const go = (verdict: Verdict) => {
    setErr("");
    const edits = editing ? { name: p.kind === "new" ? name.trim() : undefined, type: p.kind === "new" ? type : undefined, body: body.trim() } : {};
    start(async () => {
      try {
        await onDecide(verdict, { ...edits, comment: note.trim() || undefined });
      } catch (e) {
        setErr(errorText(e));
      }
    });
  };

  return (
    <li id={`p-${p.id}`} className="flex scroll-mt-20 flex-col gap-3 rounded-lg border border-border bg-surface p-3" aria-label={title}>
      <div className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 size-5 shrink-0" aria-label={`Select ${title}`} checked={picked} onChange={(e) => onPick(e.target.checked)} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="rounded-full border border-border px-2 py-0.5">{SOURCE_LABEL[p.source]}</span>
            <span>{who}</span>
            <span>· {when(p.created_at)}</span>
            {p.status === "changes" && <span className="text-warn">· waiting on {p.source === "player" ? who : "changes"}</span>}
            {p.confidence !== null && <span>· {Math.round(p.confidence * 100)}% sure</span>}
          </div>
          <h3 className="font-semibold">
            {p.kind === "addition" && p.target_id ? (
              <>
                Add to{" "}
                <Link className="underline" href={`/w/${worldId}/lore/${p.target_id}`}>
                  {p.targetName ?? "a page"}
                </Link>
              </>
            ) : (
              title
            )}
          </h3>
          {(p.cite || p.session_id) && (
            <p className="text-xs text-muted">
              {p.session_id && (
                <Link className="underline" href={`/w/${worldId}/c/${campaignId}/s/${p.session_id}`}>
                  Session {p.sessionNumber ?? ""}
                </Link>
              )}
              {p.session_id && p.cite && " · "}
              {p.cite}
            </p>
          )}
        </div>
      </div>

      {editing ? (
        <div className="flex flex-col gap-2">
          {p.kind === "new" && (
            <div className="grid gap-2 sm:grid-cols-[12rem_1fr]">
              <select aria-label="Kind" className={select} value={type} onChange={(e) => setType(e.target.value)}>
                {PITCH_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
              <input aria-label="Name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <textarea aria-label="Text" className={textarea} rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
      ) : (
        <div className="rounded-md border-l-4 border-good bg-surface-2 px-3 py-2 text-sm whitespace-pre-wrap" data-testid="proposal-diff">
          <span className="sr-only">Adds: </span>
          {p.body}
        </div>
      )}

      {p.comments.length > 0 && (
        <ul className="flex flex-col gap-1 border-l-2 border-border pl-3 text-sm" aria-label="Comments">
          {p.comments.map((c) => (
            <li key={c.id}>
              <span className="font-medium">{c.author_name}:</span> {c.body}
            </li>
          ))}
        </ul>
      )}

      {asking && <input aria-label="What to change" className={input} value={note} placeholder="What should change? The player sees this." onChange={(e) => setNote(e.target.value)} />}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={`${button} min-h-9`} disabled={pending} onClick={() => go("approved")}>
          Approve
        </button>
        <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending} onClick={() => go("belief")} title="Add it as something people in the world believe, not as fact">
          As rumor
        </button>
        {asking ? (
          <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending || !note.trim()} onClick={() => go("changes")}>
            Send
          </button>
        ) : (
          <button type="button" className={`${buttonQuiet} min-h-9 px-3`} onClick={() => setAsking(true)}>
            Ask for changes
          </button>
        )}
        <button type="button" className="text-sm text-muted underline" onClick={() => setEditing((v) => !v)}>
          {editing ? "Stop editing" : "Edit first"}
        </button>
        <button type="button" className="ml-auto text-sm text-muted underline" disabled={pending} onClick={() => go("rejected")}>
          Reject
        </button>
      </div>
      {err && (
        <p role="alert" className="text-sm text-bad">
          {err}
        </p>
      )}
    </li>
  );
}

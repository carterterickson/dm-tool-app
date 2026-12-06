"use client";

import { useState, useTransition } from "react";
import { button, buttonQuiet, card, input, label, select, textarea } from "@/components/ui/styles";
import { PITCH_TYPES, STATUS_LABEL, type Proposal } from "./proposals";

type Page = { id: string; name: string; type: string };
type Actions = {
  pitch: (p: { campaignId: string; kind: "new" | "addition"; targetId?: string; type?: string; name?: string; body: string }) => Promise<unknown>;
  revise: (p: { campaignId: string; id: string; body: string; name?: string }) => Promise<unknown>;
  withdraw: (p: { campaignId: string; id: string }) => Promise<unknown>;
  comment: (p: { campaignId: string; id: string; body: string }) => Promise<unknown>;
};

const TONE: Record<string, string> = {
  pending: "border-border text-muted",
  changes: "border-warn text-warn",
  approved: "border-good text-good",
  belief: "border-accent text-accent",
  rejected: "border-border text-muted",
};

const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't send it");

/** "Pitch lore" for players (T-10.04.01): a new entry or an addition, then the DM's answer and a thread. */
export function PitchView({
  campaignId,
  me,
  pages,
  pitches: initial,
  target = "",
  initialType,
  actions,
  preview = false,
}: {
  campaignId: string;
  me: string;
  pages: Page[];
  pitches: Proposal[];
  target?: string;
  /** Prefill the kind of entry, as from the guide's "Pitch a faction". */
  initialType?: string;
  actions: Actions;
  preview?: boolean;
}) {
  const [pitches, setPitches] = useState(initial);
  const [kind, setKind] = useState<"new" | "addition">(target ? "addition" : "new");
  const [targetId, setTargetId] = useState(target);
  const [type, setType] = useState(initialType ?? "lore");
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const pageName = (id: string | null) => pages.find((p) => p.id === id)?.name ?? "a page";

  const send = () => {
    setMsg("");
    const payload = { campaignId, kind, body, ...(kind === "new" ? { type, name } : { targetId }) };
    start(async () => {
      try {
        if (!preview) await actions.pitch(payload);
        const now = new Date().toISOString();
        setPitches((all) => [
          {
            id: `local-${now}`,
            campaign_id: campaignId,
            source: "player",
            author_id: me,
            author_name: "You",
            kind,
            target_id: kind === "addition" ? targetId : null,
            entity_type: kind === "new" ? type : "lore",
            name: kind === "new" ? name : "",
            body,
            cite: "",
            session_id: null,
            confidence: null,
            status: "pending",
            result_id: null,
            decided_at: null,
            created_at: now,
            updated_at: now,
            comments: [],
          },
          ...all,
        ]);
        setName("");
        setBody("");
        setMsg("Sent to your DM. You'll see the answer here.");
      } catch (e) {
        setMsg(errorText(e));
      }
    });
  };

  const ready = body.trim() && (kind === "new" ? name.trim() : targetId);

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Pitch lore</h1>
        <p className="text-sm text-muted">Suggest a person, place, legend or detail. Your DM decides what becomes true.</p>
      </div>
      {/* Same frame as Journal: the form on the left, your pitches beside it on a laptop. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start">
        <section className={`${card} flex flex-col gap-3 lg:sticky lg:top-28`} aria-label="New pitch">
          <div role="radiogroup" aria-label="What kind of pitch" className="grid grid-cols-2 gap-2">
            {(
              [
                ["new", "Something new"],
                ["addition", "Add to a page"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={kind === k ? `${button} border border-accent` : buttonQuiet}>
                {l}
              </button>
            ))}
          </div>
          {kind === "new" ? (
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
              <label className={label}>
                Kind
                <select className={select} value={type} onChange={(e) => setType(e.target.value)}>
                  {PITCH_TYPES.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Name
                <input className={input} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder="The Drowned Bell" />
              </label>
            </div>
          ) : (
            <label className={label}>
              Page
              <select className={select} value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                <option value="">Choose a page…</option>
                {pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={label}>
            Your idea
            <textarea
              className={textarea}
              rows={5}
              maxLength={20000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={kind === "new" ? "Fishers say the bell rings under the bay before a storm…" : "My character grew up near here and remembers…"}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={button} disabled={!ready || pending} onClick={send}>
              Send to DM
            </button>
            {msg && (
              <p role="status" className="text-sm text-muted">
                {msg}
              </p>
            )}
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-3" aria-label="Your pitches">
          <h2 className="text-lg font-semibold">Your pitches</h2>
          {pitches.length === 0 && <p className="text-sm text-muted">Nothing yet.</p>}
          <ul className="flex flex-col gap-3">
            {pitches.map((p) => (
              <PitchCard
                key={p.id}
                p={p}
                title={p.kind === "new" ? p.name : `Add to ${pageName(p.target_id)}`}
                onRevise={async (text) => {
                  if (!preview) await actions.revise({ campaignId, id: p.id, body: text });
                  setPitches((all) => all.map((x) => (x.id === p.id ? { ...x, body: text, status: "pending" } : x)));
                }}
                onWithdraw={async () => {
                  if (!preview) await actions.withdraw({ campaignId, id: p.id });
                  setPitches((all) => all.filter((x) => x.id !== p.id));
                }}
                onComment={async (text) => {
                  if (!preview) await actions.comment({ campaignId, id: p.id, body: text });
                  const now = new Date().toISOString();
                  setPitches((all) =>
                    all.map((x) => (x.id === p.id ? { ...x, comments: [...x.comments, { id: `c-${now}`, proposal_id: p.id, campaign_id: campaignId, author_id: me, author_name: "You", body: text, created_at: now }] } : x)),
                  );
                }}
                me={me}
              />
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function PitchCard({
  p,
  title,
  me,
  onRevise,
  onWithdraw,
  onComment,
}: {
  p: Proposal;
  title: string;
  me: string;
  onRevise: (body: string) => Promise<void>;
  onWithdraw: () => Promise<void>;
  onComment: (body: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(p.body);
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const open = p.status === "pending" || p.status === "changes";
  const run = (f: () => Promise<void>) => {
    setErr("");
    start(async () => {
      try {
        await f();
      } catch (e) {
        setErr(errorText(e));
      }
    });
  };

  return (
    <li className={`${card} flex flex-col gap-2`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>{when(p.created_at)}</span>
        <span className={`rounded-full border px-2 py-0.5 ${TONE[p.status]}`} data-testid="pitch-status">
          {STATUS_LABEL[p.status]}
        </span>
      </div>
      <h3 className="font-semibold">{title}</h3>
      {editing ? (
        <div className="flex flex-col gap-2">
          <textarea aria-label="Edit your pitch" className={textarea} rows={5} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2">
            <button type="button" className={`${button} min-h-9`} disabled={pending || !draft.trim()} onClick={() => run(async () => (await onRevise(draft.trim()), setEditing(false)))}>
              Send again
            </button>
            <button type="button" className={`${buttonQuiet} min-h-9`} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm whitespace-pre-wrap">{p.body}</p>
      )}
      {p.comments.length > 0 && (
        <ul className="flex flex-col gap-1 border-l-2 border-border pl-3 text-sm" aria-label="Comments">
          {p.comments.map((c) => (
            <li key={c.id}>
              <span className="font-medium">{c.author_id === me ? "You" : c.author_name}:</span> {c.body}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Reply" className={`${input} min-h-9 min-w-0 flex-1`} value={reply} maxLength={2000} placeholder="Reply…" onChange={(e) => setReply(e.target.value)} />
          <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending || !reply.trim()} onClick={() => run(async () => (await onComment(reply.trim()), setReply("")))}>
            Reply
          </button>
          {!editing && (
            <button type="button" className="text-sm text-muted underline" onClick={() => setEditing(true)}>
              Edit
            </button>
          )}
          <button type="button" className="text-sm text-muted underline" disabled={pending} onClick={() => run(onWithdraw)}>
            Withdraw
          </button>
        </div>
      )}
      {err && (
        <p role="alert" className="text-sm text-bad">
          {err}
        </p>
      )}
    </li>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import { Markdown } from "@/lib/markdown";
import { draftFromTranscript, saveTranscriptDrafts, type TranscriptDraft } from "./recap-ai";
import type { DraftProposal } from "./transcript";

type Props = { campaignId: string; sessionId: string; approvalsHref: string; ready: boolean; why?: string; defaultOpen?: boolean };

const GROUPS: { key: DraftProposal["group"]; title: string }[] = [
  { key: "update", title: "Updates to your lore" },
  { key: "new", title: "New people, places and things" },
  { key: "secret", title: "Secrets revealed" },
  { key: "consequence", title: "Consequences to come back" },
];

/** Transcript → recap drafts (F-11.03): paste or upload, review, send picks to Approvals. */
export function TranscriptPanel({ defaultOpen, ...props }: Props) {
  // Open state lives here so saving the recap (which re-renders the page) doesn't close it.
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <details className="rounded-lg border border-border bg-surface p-4" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-medium">Draft from a transcript</summary>
      <p className="mb-3 mt-1 text-sm text-muted">Paste the text from Voice Memos or any transcribing app. AI drafts the recap, lore updates, new NPCs, secrets revealed and consequences, each citing the transcript.</p>
      <Panel {...props} />
    </details>
  );
}

function Panel({ campaignId, sessionId, approvalsHref, ready, why }: Omit<Props, "defaultOpen">) {
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState("");
  const [file, setFile] = useState("");
  const [draft, setDraft] = useState<TranscriptDraft | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [useRecap, setUseRecap] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!ready) {
    return (
      <p className="text-sm text-muted">
        {why ?? "AI is off."} <Link href="/ai" className="text-accent underline">AI settings</Link>
      </p>
    );
  }

  const run = () =>
    start(async () => {
      setError(null);
      setDone(null);
      const r = await draftFromTranscript({ campaignId, sessionId, transcript: text });
      if (!r.ok) return setError(r.error);
      setDraft(r);
      setSkip(new Set());
      setUseRecap(!r.hasRecap);
    });

  const send = () =>
    start(async () => {
      if (!draft) return;
      setError(null);
      const picked = draft.proposals.filter((p) => !skip.has(p.key));
      const r = await saveTranscriptDrafts({ campaignId, sessionId, proposals: picked, recap: useRecap && !draft.hasRecap ? draft.recap : undefined });
      if (!r.ok) return setError(r.error);
      setDone(`${r.sent} sent to Approvals${r.recapSaved ? " and the recap is saved" : ""}.`);
      setDraft(null);
      router.refresh();
    });

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 1_500_000) return setError("That file is too big. Use the text export, not audio.");
    setText(await f.text());
    setFile(f.name);
    setError(null);
  };

  const unsure = draft?.names.filter((n) => !n.entry) ?? [];
  const picked = draft ? draft.proposals.filter((p) => !skip.has(p.key)).length : 0;

  return (
    <div className="flex flex-col gap-3" data-testid="transcript">
      {!draft && (
        <>
          <label htmlFor={`${id}-t`} className="text-sm font-medium">Paste the transcript</label>
          <textarea
            id={`${id}-t`}
            value={text}
            onChange={(e) => { setText(e.target.value); setFile(""); }}
            rows={6}
            placeholder="From Voice Memos: open the recording, tap the transcript button, select all, copy, paste here."
            className={textarea}
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${buttonQuiet} cursor-pointer`}>
              Upload .txt, .vtt or .srt
              <input type="file" accept=".txt,.vtt,.srt,.md,text/plain,text/vtt" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {file && <span className="text-xs text-muted">{file}</span>}
            <button type="button" onClick={run} disabled={pending || text.trim().length < 200} className={button}>
              {pending ? "Reading the session… (up to 2 min)" : "Draft recap and updates"}
            </button>
            <span className="text-xs text-muted">{text.length.toLocaleString()} characters</span>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {done && (
        <p role="status" className="text-sm text-good">
          {done} <Link href={approvalsHref} className="underline">Open Approvals</Link>
        </p>
      )}

      {draft && (
        <>
          <section className="rounded-md border border-border bg-surface-2 p-3" aria-label="Recap draft">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Recap draft</h3>
              {draft.hasRecap ? (
                <span className="text-xs text-muted">This session already has a recap, so the draft won&rsquo;t replace it.</span>
              ) : (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={useRecap} onChange={(e) => setUseRecap(e.target.checked)} className="size-5 accent-[var(--color-accent)]" /> Use as this session&rsquo;s recap
                </label>
              )}
            </div>
            <Markdown text={draft.recap} className="text-sm" />
          </section>

          {unsure.length > 0 && (
            <section role="note" className="rounded-md border border-warn bg-surface p-3 text-sm" aria-label="Name check">
              <h3 className="font-semibold">Check these names</h3>
              <ul className="mt-1 list-disc pl-5">
                {unsure.map((n) => (
                  <li key={n.name}>
                    &ldquo;{n.name}&rdquo; {n.guess ? <>might be <strong>{n.guess}</strong></> : "isn't in your lore"}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {draft.events.length > 0 && (
            <details className="rounded-md border border-border p-3">
              <summary className="cursor-pointer text-sm font-semibold">What happened ({draft.events.length} events)</summary>
              <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm">
                {draft.events.map((e, i) => (
                  <li key={i}>
                    <span className="mr-1 rounded bg-accent-soft px-1 text-xs text-accent">{e.kind}</span>
                    {e.text}
                  </li>
                ))}
              </ol>
            </details>
          )}

          {GROUPS.map((g) => {
            const list = draft.proposals.filter((p) => p.group === g.key);
            if (!list.length) return null;
            return (
              <section key={g.key} aria-label={g.title}>
                <h3 className="mb-1 text-sm font-semibold">{g.title}</h3>
                <ul className="flex flex-col gap-2">
                  {list.map((p) => (
                    <li key={p.key} className={`flex gap-2 rounded-md border p-2 ${skip.has(p.key) ? "border-dashed border-border opacity-60" : "border-border"}`}>
                      <input
                        type="checkbox"
                        checked={!skip.has(p.key)}
                        onChange={(e) => setSkip((s) => { const n = new Set(s); if (e.target.checked) n.delete(p.key); else n.add(p.key); return n; })}
                        aria-label={`Send: ${p.targetName ?? p.name}`}
                        className="mt-1 size-5 shrink-0 accent-[var(--color-accent)]"
                      />
                      <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                        <p className="font-medium">
                          {p.kind === "addition" ? <>Add to {p.targetName}</> : <>New {p.entity_type}: {p.name}</>}
                        </p>
                        <p>{p.body}</p>
                        {p.flag && <p className="text-xs text-warn">{p.flag}</p>}
                        {p.cite && <p className="line-clamp-2 text-xs text-muted">{p.cite}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={send} disabled={pending || (picked === 0 && !(useRecap && !draft.hasRecap))} className={button}>
              {pending ? "Sending…" : `Send ${picked} to Approvals${useRecap && !draft.hasRecap ? " + save recap" : ""}`}
            </button>
            <button type="button" onClick={() => setDraft(null)} disabled={pending} className={buttonQuiet}>Start over</button>
          </div>
          <p className="text-xs text-muted">AI drafts from your transcript. Nothing changes your lore until you approve it in Approvals. The transcript itself isn&rsquo;t stored.</p>
        </>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import { makeResolver } from "@/features/lore/resolver";
import type { SearchEntry } from "@/features/lore/search";
import { Markdown } from "@/lib/markdown";
import { previouslyOn, recapAsText, sentenceCount } from "./recap";

export type RecapApi = {
  save: (sessionId: string, recap: string) => Promise<unknown>;
  shared: (sessionId: string) => Promise<unknown>;
};

/**
 * Recap editor (F-06.03): three-part template, 5-sentence guide, copy for the group chat,
 * email, and the "Previously on…" read-aloud version.
 */
export function RecapEditor({
  sessionId,
  worldId,
  campaignName,
  title,
  initial,
  sharedAt,
  index,
  api,
}: {
  sessionId: string;
  worldId: string;
  campaignName: string;
  title: string;
  initial: string;
  sharedAt: string | null;
  index: SearchEntry[];
  api: RecapApi;
}) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(sharedAt);
  const first = useRef(true);
  const resolve = makeResolver(worldId, index);
  const n = sentenceCount(text);
  const plain = recapAsText(text, title);
  const readAloud = previouslyOn(text, campaignName);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      setStatus("saving");
      api.save(sessionId, text).then(
        () => setStatus("saved"),
        () => setStatus("error"),
      );
    }, 800);
    return () => clearTimeout(t);
  }, [text, sessionId, api]);

  // Save the text on screen first, so players never get a notice for an older draft.
  const markShared = async () => {
    const was = shared;
    setShared(new Date().toISOString());
    try {
      await api.save(sessionId, text);
      setStatus("saved");
      await api.shared(sessionId);
    } catch {
      setShared(was);
      setStatus("error");
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      void markShared();
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="flex flex-col gap-2">
        <MentionTextarea
          label="Recap"
          value={text}
          onChange={(v) => {
            setStatus("dirty");
            setText(v);
          }}
          index={index}
          worldId={worldId}
          rows={12}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className={n > 7 ? "text-warn" : "text-muted"}>
            {n} {n === 1 ? "sentence" : "sentences"} · aim for about 5
          </span>
          <span className="text-muted" aria-live="polite">
            {status === "saved" ? "Saved" : status === "saving" ? "Saving…" : status === "error" ? "Couldn't save" : "Unsaved"}
          </span>
        </div>
        <details className="rounded-md bg-surface-2 p-3 text-sm">
          <summary className="cursor-pointer font-medium">How to write a good recap</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li>Where we were: one line on where the party started.</li>
            <li>What happened: the two or three things that mattered, not everything.</li>
            <li>Name the NPCs they met, so players keep track of who is who.</li>
            <li>End on the open question or cliffhanger.</li>
            <li>Keep it to about five sentences; players read short recaps.</li>
          </ol>
        </details>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
          <h2 className="eyebrow">Preview</h2>
          {text.trim() ? <Markdown text={text} resolve={resolve} /> : <p className="text-sm text-muted">Nothing yet.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!shared && (
            <button type="button" onClick={() => void markShared()} className={button} disabled={!text.trim()}>
              Share with players
            </button>
          )}
          <button type="button" onClick={copy} className={buttonQuiet}>
            {copied ? "Copied" : "Copy for group chat"}
          </button>
          <a
            href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(plain)}`}
            onClick={() => void markShared()}
            className={buttonQuiet}
          >
            Email
          </a>
        </div>
        <p className="text-xs text-muted">
          {shared
            ? `Shared ${new Date(shared).toLocaleDateString()}. Players can read it under Recaps.`
            : "Not shared yet. Sharing puts it in the player portal and tells each player."}
        </p>
        {readAloud && (
          <figure className="flex flex-col gap-2 rounded-lg border border-accent bg-accent-soft p-4">
            <figcaption className="eyebrow">Read aloud next session</figcaption>
            <blockquote className="text-lg leading-relaxed">{readAloud}</blockquote>
          </figure>
        )}
      </section>
    </div>
  );
}

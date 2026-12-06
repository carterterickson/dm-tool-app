"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { button, buttonQuiet, input, select } from "@/components/ui/styles";
import { brainstorm, saveOption } from "./brainstorm";
import { KIND_KEYS, KINDS, type Kind, type Option, type Style } from "./brainstorm-kinds";

type Props = {
  worldId: string;
  campaignId?: string;
  /** The entry this panel sits on: grounds the options and allows "add to this entry". */
  entity?: { id: string; name: string };
  defaultKind?: Kind;
  pcs?: string[];
  ready: boolean;
  why?: string;
};

/** Brainstorm with many options (F-11.02): ask, get 6, refine, save one as a draft for approval. */
export function BrainstormPanel({ worldId, campaignId, entity, defaultKind = "hook", pcs = [], ready, why }: Props) {
  const id = useId();
  const [kind, setKind] = useState<Kind>(defaultKind);
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [usedCampaign, setUsedCampaign] = useState(campaignId);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<number, string>>({});
  const [pc, setPc] = useState(pcs[0] ?? "");
  const [pending, start] = useTransition();

  if (!ready) {
    return (
      <p className="text-sm text-muted">
        {why ?? "AI is off."} <Link href="/ai" className="text-accent underline">AI settings</Link>
      </p>
    );
  }

  const run = (refine?: { style: Style; n?: number }) =>
    start(async () => {
      setError(null);
      const r = await brainstorm({
        worldId,
        campaignId,
        entityId: entity?.id,
        kind,
        prompt,
        count: 6,
        refine: refine ? { ...refine, pc: refine.style === "pc" ? pc : undefined, previous: options } : undefined,
      });
      if (!r.ok) return setError(r.error);
      setOptions(r.options);
      setUsedCampaign(r.campaignId);
      setSaved({});
    });

  const save = (i: number, o: Option, addTo?: string) =>
    start(async () => {
      if (!usedCampaign) return;
      const r = await saveOption({ worldId, campaignId: usedCampaign, kind, prompt, option: o, targetId: addTo });
      setSaved((s) => ({ ...s, [i]: r.ok ? "Sent to Approvals" : (r.error ?? "Couldn't save") }));
    });

  return (
    <div className="flex flex-col gap-3" data-testid="brainstorm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]"
      >
        <label htmlFor={`${id}-kind`} className="sr-only">Kind of option</label>
        <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={select}>
          {KIND_KEYS.map((k) => (
            <option key={k} value={k}>{KINDS[k].label}</option>
          ))}
        </select>
        <label htmlFor={`${id}-prompt`} className="sr-only">What do you need?</label>
        <input
          id={`${id}-prompt`}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={500}
          placeholder={entity ? `Ideas for ${entity.name}…` : "A reason the party visits the old mine…"}
          className={input}
        />
        <button type="submit" className={button} disabled={pending}>{pending ? "Thinking…" : "Give me 6"}</button>
      </form>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {options.length > 0 && (
        <>
          <ol className="grid gap-2 lg:grid-cols-2" aria-label="Options">
            {options.map((o, i) => (
              <li key={i} className="flex flex-col gap-1 rounded-md border border-border bg-surface p-3">
                <p className="flex items-baseline gap-2">
                  <span className="font-mono text-xs text-muted">#{i + 1}</span>
                  <span className="font-semibold">{o.title}</span>
                </p>
                <p className="text-sm">{o.summary}</p>
                {o.details && <p className="whitespace-pre-line text-sm text-muted">{o.details}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending || !!saved[i]} onClick={() => save(i, o)}>
                    Save as draft
                  </button>
                  {entity && (
                    <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending || !!saved[i]} onClick={() => save(i, o, entity.id)}>
                      Add to {entity.name}
                    </button>
                  )}
                  <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending} onClick={() => run({ style: "more", n: i + 1 })}>
                    More like this
                  </button>
                  {saved[i] && <span role="status" className="text-xs text-good">{saved[i]}</span>}
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Try again:</span>
            {(["weirder", "darker", "lighter", "simpler"] as const).map((s) => (
              <button key={s} type="button" className={`${buttonQuiet} min-h-9 px-3 capitalize`} disabled={pending} onClick={() => run({ style: s })}>
                {s}
              </button>
            ))}
            {pcs.length > 0 && (
              <span className="flex items-center gap-1">
                <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending} onClick={() => run({ style: "pc" })}>
                  Tie to
                </button>
                <label htmlFor={`${id}-pc`} className="sr-only">Player character</label>
                <select id={`${id}-pc`} value={pc} onChange={(e) => setPc(e.target.value)} className={`${select} w-auto`}>
                  {pcs.map((n) => <option key={n}>{n}</option>)}
                </select>
              </span>
            )}
          </div>
          <p className="text-xs text-muted">AI drafts. Saved options wait in Approvals; nothing changes your lore until you approve it.</p>
        </>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import { randomIdea, VIBES } from "./ideas";

export type SaveText = (input: { worldId: string; campaignId: string; key: "pitch" | "start" | "name"; value: string }) => Promise<void>;

type Common = { worldId: string; campaignId: string; save?: SaveText };

/**
 * Saves as you type (a second after you stop) and when you leave the box, so the start page
 * never needs a Save button (Carter, card #334).
 */
function useAutoSave({ worldId, campaignId, save }: Common, key: "pitch" | "start" | "name", initial: string) {
  const [value, setValue] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  // The last value sent (not just confirmed), and a chain so saves land in the order they were made:
  // typing B then going back to A always ends with A stored (Codex review, PR #359).
  const sent = useRef(initial);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = (v: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!save || v.trim() === sent.current.trim()) return;
    if (key === "name" && !v.trim()) return;
    sent.current = v;
    setState("saving");
    chain.current = chain.current.then(async () => {
      try {
        await save({ worldId, campaignId, key, value: v });
        if (sent.current === v) setState("saved");
      } catch {
        if (sent.current === v) {
          sent.current = "\u0000"; // let the next change retry
          setState("error");
        }
      }
    });
  };
  // Latest flush, so leaving the page mid-debounce (Back, a link) still saves what was typed.
  const pending = useRef<(() => void) | null>(null);
  const change = (v: string) => {
    setValue(v);
    pending.current = () => flush(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(v), 1000);
  };
  useEffect(() => {
    const leave = () => {
      if (timer.current) pending.current?.();
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);
  return { value, change, flush, state };
}

function Status({ state, id }: { state: string; id: string }) {
  return (
    <p id={id} aria-live="polite" className={`min-h-4 text-xs ${state === "error" ? "text-bad" : "text-muted"}`} data-testid={`${id}-state`}>
      {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Couldn't save. Check your connection and try again." : ""}
    </p>
  );
}

/** Campaign name, optional: the placeholder name stays until you pick one. */
export function NameField({ initial, placeholder, ...c }: Common & { initial: string; placeholder: string }) {
  const s = useAutoSave(c, "name", initial);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="start-name-text" className="text-sm text-muted">
        Leave it for now if you like. With players, naming it together at the first meeting works well.
      </label>
      <input id="start-name-text" value={s.value} maxLength={120} placeholder={placeholder} onChange={(e) => s.change(e.target.value)} onBlur={(e) => s.flush(e.target.value)} aria-describedby="start-name-status" className={input} />
      <Status state={s.state} id="start-name-status" />
    </div>
  );
}

/** The one-sentence pitch, with a Random idea by vibe for when you know the feel but not the words. */
export function PitchField({ initial, placeholder, examples, ...c }: Common & { initial: string; placeholder: string; examples: string[] }) {
  const s = useAutoSave(c, "pitch", initial);
  const [vibe, setVibe] = useState("");
  const [idea, setIdea] = useState<string | null>(null);
  const roll = () => setIdea(randomIdea(vibe || undefined, idea ?? undefined)?.text ?? null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="start-pitch-text" className="sr-only">
          Pitch
        </label>
        <textarea id="start-pitch-text" rows={2} maxLength={300} value={s.value} placeholder={placeholder} onChange={(e) => s.change(e.target.value)} onBlur={(e) => s.flush(e.target.value)} aria-describedby="start-pitch-status" className={textarea} />
        <Status state={s.state} id="start-pitch-status" />
        <p className="text-xs text-muted">Like: {examples.join(" · ")}</p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3" data-testid="idea-picker">
        <p className="text-sm font-medium">Need an idea?</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex min-w-0 flex-col gap-1 text-xs text-muted sm:w-64">
            Vibe
            <select value={vibe} onChange={(e) => setVibe(e.target.value)} className={select}>
              <option value="">Any vibe</option>
              {VIBES.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={roll} className={buttonQuiet}>
            <span aria-hidden>🎲</span>&nbsp;Random idea
          </button>
        </div>
        {idea && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-sm" data-testid="idea-text">
              {idea}
            </p>
            <button
              type="button"
              onClick={() => {
                s.change(idea);
                s.flush(idea);
              }}
              className="shrink-0 self-start text-sm font-semibold text-accent hover:underline"
            >
              Use this
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** The start situation: saved as you type, and sent with "Make session 1" too. */
export function StartSituationField({ initial, ...c }: Common & { initial: string }) {
  const s = useAutoSave(c, "start", initial);
  return (
    <>
      <textarea id="start-situation" name="start" rows={3} maxLength={4000} value={s.value} onChange={(e) => s.change(e.target.value)} onBlur={(e) => s.flush(e.target.value)} aria-describedby="start-situation-status" placeholder="The ferry sinks halfway across the bay. A stranger hands one PC a sealed letter and drowns." className={textarea} />
      <Status state={s.state} id="start-situation-status" />
    </>
  );
}

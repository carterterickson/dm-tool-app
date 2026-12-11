"use client";

import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { buttonQuiet, input, textarea } from "@/components/ui/styles";
import { useFieldAi } from "@/features/ai/field-ai";
import type { suggestFields } from "@/features/ai/field-suggest";
import { ChoiceSelect } from "@/features/create/choice-select";
import { ideasFor, randomIdea, VIBES } from "./ideas";
import { START_HINT } from "./start";

/** The pitch as typed right now, so the start situation's AI writes from it (review #408). */
const PitchNow = createContext<{ pitch: string; setPitch: (v: string) => void } | null>(null);

export function StartTextProvider({ initialPitch, children }: { initialPitch: string; children: ReactNode }) {
  const [pitch, setPitch] = useState(initialPitch);
  return <PitchNow.Provider value={{ pitch, setPitch }}>{children}</PitchNow.Provider>;
}

const VIBE_OPTIONS = VIBES.map((v) => ({ value: v.key, label: v.label, group: v.group, hint: v.blurb }));

export type TableKey = "party_size" | "start_level" | "tone" | "lines" | "veils";
export type SaveText = (input: { worldId: string; campaignId: string; key: "pitch" | "start" | "name" | TableKey; value: string }) => Promise<void>;

type Common = { worldId: string; campaignId: string; save?: SaveText };

/**
 * Saves as you type (a second after you stop) and when you leave the box, so the start page
 * never needs a Save button (Carter, card #334).
 */
function useAutoSave({ worldId, campaignId, save }: Common, key: "pitch" | "start" | "name" | TableKey, initial: string) {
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

/**
 * "Your table" (usage test pick, Dec 10): players, starting level, tone, lines and veils, about a
 * minute and skippable. Saved on the campaign guide, so every AI brief and the after-session
 * cooldown round read them.
 */
export function TableFields({ initial, ...c }: Common & { initial: Partial<Record<TableKey, string>> }) {
  const size = useAutoSave(c, "party_size", initial.party_size ?? "");
  const level = useAutoSave(c, "start_level", initial.start_level ?? "");
  const tone = useAutoSave(c, "tone", initial.tone ?? "");
  const lines = useAutoSave(c, "lines", initial.lines ?? "");
  const veils = useAutoSave(c, "veils", initial.veils ?? "");
  const states = [size, level, tone, lines, veils].map((x) => x.state);
  const state = states.includes("error") ? "error" : states.includes("saving") ? "saving" : states.includes("saved") ? "saved" : "idle";
  const pick = (s: typeof size) => (e: { target: { value: string } }) => {
    s.change(e.target.value);
    s.flush(e.target.value);
  };
  return (
    <div className="flex flex-col gap-3" data-testid="start-table">
      <p className="text-sm text-muted">About a minute. The AI uses it to pitch foes, rewards and content at your table. Skip it if you don&apos;t know yet.</p>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Players
          <select value={size.value} onChange={pick(size)} className={input}>
            <option value="">Not sure yet</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={String(n)}>
                {n} {n === 1 ? "player" : "players"}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Starting level
          <select value={level.value} onChange={pick(level)} className={input}>
            <option value="">Not sure yet</option>
            {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={String(n)}>
                Level {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Tone
        <input value={tone.value} maxLength={300} placeholder="Grim and grounded, with room for jokes" onChange={(e) => tone.change(e.target.value)} onBlur={(e) => tone.flush(e.target.value)} className={input} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Lines (never in the game)
          <textarea rows={2} value={lines.value} maxLength={1000} placeholder="One per line, e.g. harm to children" onChange={(e) => lines.change(e.target.value)} onBlur={(e) => lines.flush(e.target.value)} className={textarea} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Veils (off screen only)
          <textarea rows={2} value={veils.value} maxLength={1000} placeholder="One per line, e.g. torture" onChange={(e) => veils.change(e.target.value)} onBlur={(e) => veils.flush(e.target.value)} className={textarea} />
        </label>
      </div>
      <Status state={state} id="start-table-status" />
    </div>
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
  const shared = useContext(PitchNow);
  const change = (v: string) => {
    s.change(v);
    shared?.setPitch(v);
  };
  const [vibe, setVibe] = useState("");
  const [idea, setIdea] = useState<string | null>(null);
  const roll = () => setIdea(randomIdea(vibe || undefined, idea ?? undefined)?.text ?? null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="start-pitch-text" className="sr-only">
          Pitch
        </label>
        <textarea id="start-pitch-text" rows={2} maxLength={300} value={s.value} placeholder={placeholder} onChange={(e) => change(e.target.value)} onBlur={(e) => s.flush(e.target.value)} aria-describedby="start-pitch-status" className={textarea} />
        <Status state={s.state} id="start-pitch-status" />
        <p className="text-xs text-muted">Like: {examples.join(" · ")}</p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3" data-testid="idea-picker">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm font-medium">
          Need an idea?
          <span className="text-xs font-normal text-muted" data-testid="idea-count">
            {ideasFor(vibe || undefined).length} ideas{vibe ? " in this vibe" : ` in ${VIBES.length} vibes`}
          </span>
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex min-w-0 flex-col gap-1 text-xs text-muted sm:w-72">
            <span id="start-vibe-label">Vibe</span>
            <ChoiceSelect label="Vibe" value={vibe} options={VIBE_OPTIONS} placeholder="Any vibe" onChange={setVibe} />
          </div>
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
                change(idea);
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

/** The start situation: saved as you type, and sent with "Make session 1" too. AI writes it from the pitch (#408). */
export function StartSituationField({ initial, campaignName = "", aiCall, ...c }: Common & { initial: string; campaignName?: string; aiCall?: typeof suggestFields }) {
  const s = useAutoSave(c, "start", initial);
  const pitch = useContext(PitchNow)?.pitch.trim() ?? "";
  const pick = (text: string) => {
    s.change(text);
    s.flush(text);
  };
  const ai = useFieldAi({
    label: "Start situation",
    cta: pitch ? "Write it from my pitch" : "Suggest a start situation",
    keepAll: true,
    call: aiCall,
    onPick: pick,
    input: () => ({
      worldId: c.worldId,
      campaignId: c.campaignId,
      kind: "Campaign start situation (the strong start of session 1)",
      name: campaignName,
      summary: pitch,
      known: { Pitch: pitch, "Draft so far": s.value.slice(0, 2000) },
      ask: [{ key: "start", label: "Start situation", hint: START_HINT, long: true }],
    }),
  });
  return (
    <div className="flex flex-col gap-2" data-testid="start-ai">
      <div className="flex flex-wrap items-center gap-x-3">
        {ai.wide}
        {!pitch && <span className="text-xs text-muted">Tip: write a pitch first and the AI builds the opening from it.</span>}
      </div>
      <textarea id="start-situation" name="start" rows={4} maxLength={4000} value={s.value} onChange={(e) => s.change(e.target.value)} onBlur={(e) => s.flush(e.target.value)} aria-describedby="start-situation-status" placeholder="The ferry sinks halfway across the bay. A stranger hands one PC a sealed letter and drowns." className={textarea} />
      <Status state={s.state} id="start-situation-status" />
      {ai.list}
    </div>
  );
}

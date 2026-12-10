"use client";

import { useRef, useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { ChoiceSelect, type ChoiceOption } from "@/features/create/choice-select";
import { randomField } from "@/features/create/generators";
import { DiceIcon, QuillIcon } from "@/features/create/rollers";
import type { NpcCardAi } from "@/features/ai/npc-card";
import { fillDraft, pickDraft, rollNo, rollWant, rollYes, type Card, type CardDraft, type DraftPicks, type NpcOption } from "./npc-cards";

export type NpcCardAiCall = (req: { npcId: string; name: string; want: string; yes: string; no: string; voice: string; part: "about" | "lines" }) => Promise<NpcCardAi>;

type About = { want: string; yes: string; no: string; voice: string };
const EMPTY: About = { want: "", yes: "", no: "", voice: "" };

const field = `${input} min-h-10 py-2 sm:text-sm`;
const iconBtn = "grid size-9 shrink-0 place-items-center rounded-md border border-border text-muted hover:bg-surface-2 hover:text-text disabled:opacity-50";

/**
 * Guided NPC card for the prep step (Carter #214): pick an NPC (suggested ones first, with why),
 * fill what they want, what gets a yes or a no, and how they sound (by hand, dice or AI), then
 * edit the opening line, replies and big moment drafted from those. Adds one checklist line.
 */
export function NpcCardBuilder({
  npcs,
  ai,
  aiWhy,
  onAdd,
  title = "Make an NPC card",
  intro = "Pick who, say what they want, and the lines draft themselves. Change anything.",
  addLabel = "Save card",
  addedNote = "Saved",
}: {
  npcs: NpcOption[];
  ai?: NpcCardAiCall;
  aiWhy?: string;
  /** Returns an error to show when the card can't be saved; the card then stays on screen. */
  onAdd: (card: Card) => string | void;
  title?: string;
  intro?: string;
  addLabel?: string;
  addedNote?: string;
}) {
  const [npcId, setNpcId] = useState("");
  const [about, setAbout] = useState<About>(EMPTY);
  const [picks, setPicks] = useState<DraftPicks | null>(null);
  const [edits, setEdits] = useState<Partial<CardDraft>>({});
  const [busy, setBusy] = useState<"" | "about" | "lines">("");
  const [error, setError] = useState("");
  const [added, setAdded] = useState("");
  const [, start] = useTransition();

  const suggested = npcs.filter((n) => n.reasons.length);
  const options: ChoiceOption[] = [
    ...suggested.map((n) => ({ value: n.id, label: n.name, group: "Suggested for this session", hint: n.reasons.join(" · ") })),
    ...npcs.filter((n) => !n.reasons.length).map((n) => ({ value: n.id, label: n.name, group: "All NPCs", hint: n.summary || undefined })),
  ];
  const npc = npcs.find((n) => n.id === npcId);
  const name = npc?.name ?? npcId;
  const draft = picks ? fillDraft(about, picks) : null;
  const lines: CardDraft | null = draft && { opening: edits.opening ?? draft.opening, replies: edits.replies ?? draft.replies, moment: edits.moment ?? draft.moment };

  // Each card gets a new number; an AI reply for an older card is dropped.
  const cardNo = useRef(0);
  const choose = (v: string) => {
    cardNo.current++;
    setBusy("");
    const n = npcs.find((x) => x.id === v);
    setNpcId(v);
    setAbout(n ? { want: n.want, yes: n.yes, no: n.no, voice: n.voice } : EMPTY);
    setPicks(pickDraft(Math.random));
    setEdits({});
    setError("");
    setAdded("");
  };
  const set = (k: keyof About, v: string) => setAbout((a) => ({ ...a, [k]: v }));
  const roll = () => ({ want: rollWant(Math.random), yes: rollYes(Math.random), no: rollNo(Math.random), voice: randomField("npc", "voice", Math.random) ?? "" });

  const runAi = (part: "about" | "lines") => {
    if (!ai) return;
    setBusy(part);
    setError("");
    const asked = cardNo.current;
    start(async () => {
      const res = await ai({ npcId: npc?.id ?? "", name, ...about, part });
      if (asked !== cardNo.current) return;
      setBusy("");
      if (!res.ok) return setError(res.error);
      if (res.part === "about") setAbout({ want: res.want, yes: res.yes, no: res.no, voice: res.voice });
      else setEdits({ opening: res.opening, replies: res.replies, moment: res.moment });
    });
  };

  const add = () => {
    if (!lines) return;
    cardNo.current++;
    setBusy("");
    const problem = onAdd({ id: npc?.id ?? "", name, ...about, ...lines });
    if (problem) return setError(problem);
    setError("");
    setAdded(name);
    setNpcId("");
    setAbout(EMPTY);
    setPicks(null);
    setEdits({});
  };

  const aiButton = (part: "about" | "lines", label: string) =>
    ai ? (
      <button type="button" onClick={() => runAi(part)} disabled={!!busy} className={`${buttonQuiet} min-h-9 text-sm`}>
        <QuillIcon className="text-accent" />
        {busy === part ? "Writing…" : label}
      </button>
    ) : aiWhy ? (
      <span className="text-xs text-muted">{aiWhy}</span>
    ) : null;

  return (
    <section aria-labelledby="npc-card-h" className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <div>
        <h4 id="npc-card-h" className="text-base font-semibold">
          {title}
        </h4>
        <p className="text-sm text-muted">{intro}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">
          <span className="text-muted">1 ·</span> Who
        </p>
        {npcs.length ? (
          <ChoiceSelect label="NPC" value={npcId} options={options} allowCustom placeholder={suggested.length ? `Choose an NPC (${suggested.length} suggested)` : "Choose an NPC"} onChange={choose} />
        ) : (
          <ChoiceSelect label="NPC" value={npcId} options={[]} allowCustom placeholder="Type a name" onChange={choose} />
        )}
        {npc && npc.reasons.length > 0 && <p className="text-xs text-muted">Suggested: {npc.reasons.join(" · ")}</p>}
        {added && !npcId && (
          <p role="status" className="text-xs font-medium text-good">
            {addedNote}: {added}&rsquo;s card.
          </p>
        )}
      </div>

      {npcId && (
        <div className="flex flex-col gap-3" role="group" aria-label="About them">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              <span className="text-muted">2 ·</span> About them
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setAbout(roll())} className={`${buttonQuiet} min-h-9 text-sm`}>
                <DiceIcon />
                Roll all
              </button>
              {aiButton("about", "Fill with AI")}
            </div>
          </div>
          <Row id="npc-want" label="What they want" hint="In their words: “I just want my boat back.”" value={about.want} onChange={(v) => set("want", v)} onRoll={() => set("want", rollWant(Math.random))} />
          <div className="grid gap-3">
            <Row id="npc-yes" label="They say yes if" hint="you pay up front" value={about.yes} onChange={(v) => set("yes", v)} onRoll={() => set("yes", rollYes(Math.random))} />
            <Row id="npc-no" label="They say no if" hint="you threaten them" value={about.no} onChange={(v) => set("no", v)} onRoll={() => set("no", rollNo(Math.random))} />
          </div>
          <Row id="npc-voice" label="How they sound" hint="Slow drawl; taps a ring on the table" value={about.voice} onChange={(v) => set("voice", v)} onRoll={() => set("voice", randomField("npc", "voice", Math.random) ?? "")} />
        </div>
      )}

      {lines && (
        <div className="flex flex-col gap-3" role="group" aria-label="Their lines">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">
              <span className="text-muted">3 ·</span> Their lines <span className="font-normal text-muted">· drafted from above, edit freely</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPicks(pickDraft(Math.random));
                  setEdits({});
                }}
                className={`${buttonQuiet} min-h-9 text-sm`}
              >
                <DiceIcon />
                Redraft
              </button>
              {aiButton("lines", "Write with AI")}
            </div>
          </div>
          <Text id="npc-opening" label="Opening line" rows={2} value={lines.opening} onChange={(v) => setEdits((e) => ({ ...e, opening: v }))} />
          <Text id="npc-replies" label="Replies (one per line)" rows={5} value={lines.replies} onChange={(v) => setEdits((e) => ({ ...e, replies: v }))} />
          <Text id="npc-moment" label="The big moment" rows={2} value={lines.moment} onChange={(v) => setEdits((e) => ({ ...e, moment: v }))} />
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
      {lines && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <button type="button" onClick={add} className={button}>
            {addLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              cardNo.current++;
              setBusy("");
              setNpcId("");
              setPicks(null);
            }}
            className={`${buttonQuiet}`}
          >
            Start over
          </button>
        </div>
      )}
    </section>
  );
}

function Row({ id, label, hint, value, onChange, onRoll }: { id: string; label: string; hint: string; value: string; onChange: (v: string) => void; onRoll: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {label}
      </label>
      <div className="flex gap-2">
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={hint} maxLength={300} className={`${field} min-w-0 flex-1`} />
        <button type="button" onClick={onRoll} aria-label={`Random: ${label.toLowerCase()}`} title="Random" className={iconBtn}>
          <DiceIcon size={14} />
        </button>
      </div>
    </div>
  );
}

function Text({ id, label, rows, value, onChange }: { id: string; label: string; rows: number; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {label}
      </label>
      <textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} maxLength={800} className={`${input} py-2 sm:text-sm`} />
    </div>
  );
}

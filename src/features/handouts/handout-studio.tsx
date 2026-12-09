"use client";

import { useState } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { useDisplaySender } from "@/features/display/sender";
import { HandoutView, STYLES, type HandoutStyle } from "./handout-view";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldAi } from "@/features/ai/field-ai";
import { splitHandout } from "./handout-ai";

const small = buttonQuiet.replace("px-4", "px-3");

export type HandoutRow = { id: string; title: string; style: HandoutStyle; body: string; assetId: string | null; clueId: string | null; revealedAt: string | null };

export type HandoutsApi = {
  save: (h: Omit<HandoutRow, "revealedAt" | "id"> & { id?: string }) => Promise<string>;
  remove: (id: string) => Promise<void>;
  /** Marks the handout revealed; with a session and a linked clue, logs the clue as found. */
  reveal: (input: { id: string; sessionId: string | null }) => Promise<void>;
};

const blank = (): HandoutRow => ({ id: "", title: "", style: "letter", body: "", assetId: null, clueId: null, revealedAt: null });

/**
 * Handouts (F-09.03): write a letter, poster, broadsheet or journal page, preview it as the
 * players will see it, show it on the TV, or print it.
 */
export function HandoutStudio({
  api,
  initial,
  images,
  clues,
  sessionId,
  worldId,
}: {
  /** With a world, "Write it with AI" appears under the text. */
  worldId?: string;
  api: HandoutsApi;
  initial: HandoutRow[];
  images: { id: string; name: string; src: string }[];
  clues: { id: string; name: string; type: string }[];
  sessionId: string | null;
}) {
  const tv = useDisplaySender();
  const [rows, setRows] = useState(initial);
  const [cur, setCur] = useState<HandoutRow>(initial[0] ?? blank());
  const [status, setStatus] = useState("");
  const image = images.find((i) => i.id === cur.assetId)?.src ?? null;
  const content = { title: cur.title || "Untitled", style: cur.style, body: cur.body, image };

  async function save(): Promise<string> {
    const id = await api.save({ id: cur.id || undefined, title: cur.title || "Untitled", style: cur.style, body: cur.body, assetId: cur.assetId, clueId: cur.clueId });
    const next = { ...cur, id };
    setCur(next);
    setRows((all) => (all.some((r) => r.id === id) ? all.map((r) => (r.id === id ? next : r)) : [next, ...all]));
    setStatus("Saved");
    return id;
  }

  async function reveal() {
    const id = await save();
    tv.show({ mode: "handout", handout: content });
    await api.reveal({ id, sessionId });
    const at = new Date().toISOString();
    setCur((c) => ({ ...c, revealedAt: at }));
    setRows((all) => all.map((r) => (r.id === id ? { ...r, revealedAt: at } : r)));
    const clue = clues.find((c) => c.id === cur.clueId);
    setStatus(`On the TV${clue && sessionId ? `; “${clue.name}” marked found` : ""}`);
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 print:p-0">
      <style>{"@media print { body > div > header, nav[aria-label='Areas'] { display: none !important } }"}</style>
      <header className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Handouts</h1>
          <p className="text-sm text-muted">Letters, posters and clues to hand the table.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={small} onClick={tv.openTv}>
            Open TV window
          </button>
          <button
            type="button"
            className={button}
            onClick={() => {
              setCur(blank());
              setStatus("");
            }}
          >
            New handout
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <ul aria-label="Handout list" className="flex flex-col gap-1 lg:w-56 print:hidden">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" aria-current={cur.id === r.id} onClick={() => setCur(r)} className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm ${cur.id === r.id ? "bg-surface-2" : "hover:bg-surface-2"}`}>
                <span className="truncate">{r.title || "Untitled"}</span>
                {r.revealedAt && <span className="text-xs text-muted">shown</span>}
              </button>
            </li>
          ))}
          {!rows.length && <li><EmptyState compact icon="image" title="No handouts yet" hint="Write a letter or poster above and save it." /></li>}
        </ul>

        <form
          className="flex flex-1 flex-col gap-3 print:hidden"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="text-xs text-muted">
            Title
            <input className={input} value={cur.title} onChange={(e) => setCur({ ...cur, title: e.target.value })} placeholder="e.g. A letter sealed in black wax" />
          </label>
          <div role="group" aria-label="Style" className="flex flex-wrap gap-1">
            {STYLES.map((s) => (
              <button key={s.key} type="button" aria-pressed={cur.style === s.key} onClick={() => setCur({ ...cur, style: s.key })} className={`${small} ${cur.style === s.key ? "!border-accent !bg-accent-soft" : ""}`}>
                {s.label}
              </button>
            ))}
          </div>
          <label className="text-xs text-muted">
            Text (blank line = new paragraph)
            <textarea className={`${input} min-h-40 py-2`} value={cur.body} onChange={(e) => setCur({ ...cur, body: e.target.value })} />
          </label>
          {worldId && (
            <FieldAi
              label="Handout text"
              cta={cur.body.trim() ? "Rewrite it with AI" : "Write it with AI"}
              input={() => {
                const style = STYLES.find((x) => x.key === cur.style)?.label ?? cur.style;
                const clue = clues.find((c) => c.id === cur.clueId)?.name;
                return {
                  worldId,
                  kind: `Player handout: ${style}`,
                  name: cur.title,
                  summary: "",
                  known: Object.fromEntries(
                    [
                      ["Style", style],
                      ["Clue it carries", clue ?? ""],
                      ["What the DM wrote so far", cur.body.slice(0, 2000)],
                    ].filter(([, v]) => v),
                  ),
                  ask: [
                    {
                      key: "body",
                      label: "Handout text",
                      hint: `The full text of the ${style.toLowerCase()} the players hold, 60 to 180 words, in the in-world voice of whoever wrote it (their education, mood and agenda show in the words). Blank line between paragraphs. ${clue ? "The clue must be in it, findable but not spelled out. " : ""}Use names from the campaign. No narration, no DM notes, nothing the writer couldn't know. If the DM wrote some already, keep their facts and improve it. Start the option with one plain line for the DM (not part of the handout), under 15 words: who wrote it and what it actually says or asks, the thing that sets this version apart from the other two (like "Fenmoor invites them to dinner and asks them to come unarmed"). Then a line with only ---, then the handout text.`,
                      secret: false,
                      long: true,
                    },
                  ],
                };
              }}
              onPick={(t) => setCur({ ...cur, body: splitHandout(t).body })}
              view={(t) => {
                const { gist, body } = splitHandout(t);
                return { text: body, gist: gist || undefined };
              }}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-muted">
              Picture
              <select className={input} value={cur.assetId ?? ""} onChange={(e) => setCur({ ...cur, assetId: e.target.value || null })}>
                <option value="">None</option>
                {images.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted">
              Delivers clue or secret
              <select className={input} value={cur.clueId ?? ""} onChange={(e) => setCur({ ...cur, clueId: e.target.value || null })}>
                <option value="">None</option>
                {clues.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={small}>
              Save
            </button>
            <button type="button" className={button} onClick={reveal}>
              Reveal on TV
            </button>
            <button type="button" className={small} onClick={() => window.print()}>
              Print or save PDF
            </button>
            {cur.id && (
              <button
                type="button"
                className={`${small} text-bad`}
                onClick={async () => {
                  if (!window.confirm(`Delete “${cur.title}”?`)) return;
                  await api.remove(cur.id);
                  setRows((all) => all.filter((r) => r.id !== cur.id));
                  setCur(blank());
                }}
              >
                Delete
              </button>
            )}
            <span role="status" className="text-xs text-muted">
              {status}
            </span>
          </div>
        </form>

        <div className="w-full max-w-sm self-center lg:w-80 print:max-w-none print:w-full">
          <HandoutView h={content} />
        </div>
      </div>
    </div>
  );
}

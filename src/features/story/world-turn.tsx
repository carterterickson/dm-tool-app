"use client";

import { useMemo, useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { flavorEvent } from "@/features/ai/brainstorm";
import { suggestFields } from "@/features/ai/field-suggest";
import { QuillIcon } from "@/features/create/rollers";
import { applyWorldTurn } from "./actions";
import {
  ELAPSED,
  proposeWorldTurn,
  type Elapsed,
  type Proposal,
  type WorldInput,
} from "./living";

type Choice = Proposal & { keep: boolean; asRumor: boolean; secret: boolean };

/** World turn wizard (T-07.04.01–03): pick elapsed time, roll, approve/edit/reject, apply. */
export function WorldTurn({
  worldId,
  campaignId,
  input: world,
  preview,
  flavor,
}: {
  worldId: string;
  campaignId: string;
  input: WorldInput;
  preview?: boolean;
  flavor?: boolean;
}) {
  const [ideas, setIdeas] = useState<Record<string, string[] | string>>({});
  const [flavoring, startFlavor] = useTransition();
  const askFlavor = (c: Choice) =>
    startFlavor(async () => {
      const r = await flavorEvent({
        worldId,
        campaignId,
        text: c.text,
        source: c.sourceName,
      });
      setIdeas((x) => ({ ...x, [c.key]: r.ok ? r.options : r.error }));
    });
  const [elapsed, setElapsed] = useState<Elapsed>("weeks");
  const [when, setWhen] = useState("");
  const [seed, setSeed] = useState<number | null>(preview ? 7 : null);
  const [edits, setEdits] = useState<Record<string, Partial<Choice>>>({});
  const [pending, start] = useTransition();
  const [result, setResult] = useState<string | null>(null);

  const proposals = useMemo(
    () => (seed === null ? [] : proposeWorldTurn(world, elapsed, seed)),
    [world, elapsed, seed],
  );
  // AI moves (prompt audit spot "worldturn"): one move per faction from its goals, added beside the rolled events.
  const [aiMoves, setAiMoves] = useState<Proposal[]>([]);
  const [aiNote, setAiNote] = useState("");
  const [moving, startMoves] = useTransition();
  const askMoves = () => {
    const factions = world.factions.slice(0, 12);
    const span =
      ELAPSED.find((e) => e.key === elapsed)?.label.toLowerCase() ??
      "a week or two";
    setAiNote("");
    startMoves(async () => {
      const r = await suggestFields({
        worldId,
        campaignId,
        kind: "World turn: what each faction does offscreen between sessions",
        name: `${span} pass in the world`,
        summary: "",
        known: {
          "Time that passes": span,
          ...(when ? { "In-world date": when } : {}),
        },
        ask: factions.map((f) => {
          const goals = [
            f.fields.goal_short_1,
            f.fields.goal_short_2,
            f.fields.goal_mid,
            f.fields.goal,
            f.fields.plan,
          ]
            .filter(Boolean)
            .join("; ");
          return {
            key: f.id,
            label: `${f.name}: their move`,
            hint: `One offscreen event in one sentence, under 30 words: what ${f.name} does in ${span} to push toward ${goals ? `their goals (${goals.slice(0, 300)})` : "what they want"}. Concrete and visible in the world, so it can turn into a rumor or something the party notices. Escalate from what they did before; aim at a PC or the party where it fits.`,
            secret: false,
            long: false,
          };
        }),
        count: 1,
      }).catch(() => ({
        ok: false as const,
        error: "Couldn't reach the AI. Try again.",
      }));
      if (!r.ok) return setAiNote(r.error);
      const moves = factions
        .filter((f) => r.options[f.id]?.[0])
        .map((f): Proposal => ({
          key: `ai-${f.id}-${Date.now()}`,
          text: r.options[f.id][0].slice(0, 200),
          source: f.id,
          sourceName: f.name,
          roll: "AI move",
          effects: [],
          rumor: true,
        }));
      setAiMoves(moves);
      setAiNote(moves.length ? "" : "The AI came back empty. Try again.");
    });
  };
  // Pick B (card #568): events grouped by who acted.
  const groupOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of [...world.factions, ...world.fronts])
      m.set(r.id, "Factions and threats");
    for (const r of world.situations) m.set(r.id, "Situations");
    for (const r of world.npcs ?? []) m.set(r.id, "NPCs");
    for (const r of world.clocks) m.set(r.id, "Clocks");
    return m;
  }, [world]);
  const choices: Choice[] = [...proposals, ...aiMoves].map((p) => ({
    ...p,
    keep: true,
    asRumor: p.rumor,
    secret: false,
    ...edits[p.key],
  }));
  const set = (key: string, patch: Partial<Choice>) =>
    setEdits((e) => ({ ...e, [key]: { ...e[key], ...patch } }));
  const nothing =
    world.factions.length +
      world.fronts.length +
      world.situations.length +
      world.clocks.length +
      (world.npcs?.length ?? 0) ===
    0;

  function apply() {
    const events = choices
      .filter((c) => c.keep)
      .map((c) => ({
        text: c.text,
        source: c.source && /^[0-9a-f-]{36}$/.test(c.source) ? c.source : null,
        effects: c.effects,
        rumor: c.asRumor && !c.secret,
        secret: c.secret,
      }));
    if (preview) {
      setResult(`Preview: would save ${events.length} events.`);
      return;
    }
    start(async () => {
      const r = await applyWorldTurn({ worldId, campaignId, when, events });
      setResult(`World turn ${r.turn} saved: ${r.count} events.`);
      setSeed(null);
      setEdits({});
      setAiMoves([]);
    });
  }

  return (
    <section
      aria-labelledby="turn-h"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 basis-48 flex-1 flex-col">
          <h2 id="turn-h" className="text-lg font-semibold">
            This turn
          </h2>
          <p className="text-sm text-muted">
            Run it between sessions. Nothing changes until you approve.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Time since last session
          <select
            value={elapsed}
            onChange={(e) => {
              setElapsed(e.target.value as Elapsed);
              setEdits({});
            }}
            className={`${input} min-h-9 sm:text-sm`}
          >
            {ELAPSED.map((e) => (
              <option key={e.key} value={e.key}>
                {e.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          In-world date (optional)
          <input
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            maxLength={120}
            placeholder="e.g. 3rd of Highsun"
            className={`${input} min-h-9 w-44 sm:text-sm`}
          />
        </label>
        <button
          type="button"
          disabled={nothing}
          onClick={() => {
            setSeed(Math.floor(Math.random() * 1e9));
            setEdits({});
            setResult(null);
          }}
          className={seed === null ? button : buttonQuiet}
        >
          {seed === null ? "Roll the world turn" : "Reroll"}
        </button>
      </div>
      {flavor && world.factions.length > 0 && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={askMoves}
            disabled={moving}
            aria-busy={moving}
            className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2 disabled:opacity-60"
          >
            <QuillIcon size={14} className={moving ? "animate-pulse" : ""} />
            {moving
              ? "Thinking… (about 15 seconds)"
              : aiMoves.length
                ? "Suggest new faction moves"
                : "Suggest each faction's move with AI"}
          </button>
          {aiNote && (
            <p role="alert" className="text-xs text-bad">
              {aiNote}
            </p>
          )}
        </div>
      )}
      {nothing && (
        <p className="text-sm text-muted">
          Add a faction, threat, situation or clock first. Factions need a goal
          clock to make progress.
        </p>
      )}
      {seed !== null && choices.length === 0 && (
        <p className="text-sm text-muted">
          Quiet stretch: nothing moved this time.
        </p>
      )}
      {choices.length > 0 && (
        <>
          <p className="text-sm text-muted">
            Grouped by who acted. Untick anything you don&apos;t want; click a
            line to change its words.
          </p>
          <ul className="flex flex-col gap-3" aria-label="Proposed events">
            {[
              ...new Set(
                choices.map((c) => groupOf.get(c.source ?? "") ?? "Other"),
              ),
            ].map((g) => (
              <li key={g} className="flex flex-col">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {g}
                </h3>
                <ul className="flex flex-col" aria-label={g}>
                  {choices
                    .filter(
                      (c) => (groupOf.get(c.source ?? "") ?? "Other") === g,
                    )
                    .map((c) => (
                      <li
                        key={c.key}
                        className={`flex flex-col gap-1.5 border-t border-border py-2.5 first:border-t-0 ${c.keep ? "" : "opacity-60"}`}
                      >
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={c.keep}
                            onChange={(e) =>
                              set(c.key, { keep: e.target.checked })
                            }
                            aria-label={`Keep: ${c.text}`}
                            className="mt-2 size-5 shrink-0 accent-[var(--color-accent)]"
                          />
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <textarea
                              rows={1}
                              value={c.text}
                              onChange={(e) =>
                                set(c.key, { text: e.target.value })
                              }
                              maxLength={200}
                              aria-label={`Event from ${c.sourceName}`}
                              className={`${input} min-h-9 resize-none border-transparent bg-transparent px-2 py-1.5 [field-sizing:content] hover:border-border focus:border-border sm:text-[15px]`}
                            />
                            <span className="px-2 text-xs text-muted">
                              {c.sourceName} · {c.roll}
                              {c.effects.map((fx, i) => (
                                <span
                                  key={i}
                                  className="font-semibold text-accent"
                                >
                                  {" "}
                                  ·{" "}
                                  {fx.kind === "tick"
                                    ? `tick +${fx.by}`
                                    : fx.kind === "portent"
                                      ? "portent advances"
                                      : fx.kind === "field"
                                        ? fx.values.whereabouts
                                          ? "moves"
                                          : "next move done"
                                        : fx.status}
                                </span>
                              ))}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-3 pl-7 text-xs">
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={c.asRumor && !c.secret}
                              disabled={c.secret}
                              onChange={(e) =>
                                set(c.key, { asRumor: e.target.checked })
                              }
                            />{" "}
                            Turn into a rumor
                          </label>
                          <label className="flex items-center gap-1 text-dm-only">
                            <input
                              type="checkbox"
                              checked={c.secret}
                              onChange={(e) =>
                                set(c.key, { secret: e.target.checked })
                              }
                            />{" "}
                            Keep secret
                          </label>
                        </div>
                        {flavor && (
                          <div className="flex flex-col gap-1 pl-7">
                            <button
                              type="button"
                              onClick={() => askFlavor(c)}
                              disabled={flavoring}
                              className="self-start text-xs text-accent hover:underline disabled:opacity-50"
                            >
                              {flavoring
                                ? "Writing…"
                                : "AI flavor: 3 ways to say it"}
                            </button>
                            {typeof ideas[c.key] === "string" && (
                              <p role="alert" className="text-xs text-bad">
                                {ideas[c.key]}
                              </p>
                            )}
                            {Array.isArray(ideas[c.key]) && (
                              <ul
                                className="flex flex-col gap-1"
                                aria-label={`Flavor for ${c.sourceName}`}
                              >
                                {(ideas[c.key] as string[]).map((o, i) => (
                                  <li key={i}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        set(c.key, { text: o });
                                        setIdeas((x) => ({
                                          ...x,
                                          [c.key]: [],
                                        }));
                                      }}
                                      className="w-full rounded border border-dashed border-border px-2 py-1 text-left text-xs hover:bg-accent-soft"
                                    >
                                      {o}
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
      {choices.length > 0 && (
        <button
          type="button"
          onClick={apply}
          disabled={pending || !choices.some((c) => c.keep)}
          className={`${button} self-start`}
        >
          {pending
            ? "Saving…"
            : `Approve ${choices.filter((c) => c.keep).length} events`}
        </button>
      )}
      {result && (
        <p role="status" className="text-sm text-good">
          {result}
        </p>
      )}
    </section>
  );
}

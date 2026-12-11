"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { button, buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import { AutoBox, PencilIcon } from "@/features/ai/field-ai";
import { requestMood, audioSource } from "@/features/audio/links";
import { blockJob, blockType, blockVariant, questionKey } from "@/features/blocks/catalog";
import type { makeResolver } from "@/features/lore/resolver";
import type { SearchEntry } from "@/features/lore/search";
import { Markdown } from "@/lib/markdown";
import type { EventRow } from "./api";
import {
  dueReveals,
  fittingLinks,
  hasKit,
  parseNpcLines,
  parseOutcomes,
  reskinned,
  sceneKit,
  type OutcomeTap,
  type PlannedReveal,
  type RunBlock,
  type RunPlan,
  type SceneKit,
} from "./run-blocks";
import type { Reskin, TableAiResult, TableIdea } from "./table-ai";
import { readScene, sceneText } from "@/features/blocks/scene";
import { SceneSections } from "./scene-run";

/** What Run reads for blocks: tonight's blocks and spares, taps so far, and tonight's reskins. */
export type RunData = {
  blocks: RunBlock[];
  plan: RunPlan;
  taps: OutcomeTap[];
  reskins: Record<string, Reskin>;
  aiReady: boolean;
};

/** Everything block Run writes. Real server actions in the app; fakes on the /dev preview. */
export type BlockApi = {
  saveTap: (i: { sessionId: string; blockId: string; blockName: string; outcome: string; note?: string }) => Promise<{ tap: OutcomeTap; event: EventRow }>;
  noteTap: (i: { sessionId: string; at: string; note: string }) => Promise<OutcomeTap[]>;
  swapSpare: (i: { sessionId: string; spareId: string; currentId: string | null }) => Promise<{ order: string[]; spares: string[] }>;
  saveReskin: (i: { sessionId: string; blockId: string; reskin: Reskin | null }) => Promise<unknown>;
  revealToPlayers: (i: { sessionId: string; entityId: string }) => Promise<{ event: EventRow; players: number; name: string; secret?: boolean }>;
  offScriptIdeas: (i: { worldId: string; campaignId: string; block: string; did: string }) => Promise<TableAiResult>;
  twistIdeas: (i: { worldId: string; campaignId: string; block: string }) => Promise<TableAiResult>;
  reskinSpare: (i: { worldId: string; campaignId: string; block: string; spare: string; where: string }) => Promise<{ ok: true; reskin: Reskin; cost: number } | { ok: false; error: string }>;
  /** "Write one now": a read-aloud for a block without one (usage test pick, Dec 10). */
  readAloudNow?: (i: { worldId: string; campaignId: string; block: string }) => Promise<{ ok: true; text: string; cost: number } | { ok: false; error: string }>;
  /** Saves one field on the block, so the new read-aloud is there next time too. */
  saveBlockField?: (i: { blockId: string; key: string; value: string }) => Promise<unknown>;
};

/** Fired by "Set the scene" for a TV picture; the cockpit's TV corner shows it. */
export const TV_SHOW_EVENT = "dmtool:tv-show";

export type BlockLook = "a" | "b" | "c";

type Ctx = {
  worldId: string;
  campaignId: string;
  sessionId: string;
  api: BlockApi;
  onEvent: (e: EventRow) => void;
  /** A secret was revealed to the players: the story tools mark it revealed too. */
  onSecretRevealed?: (id: string) => void;
  /** Saves a session log line and shows the saved event. */
  log: (text: string) => Promise<void>;
  openView: (href: string) => void;
  preview?: boolean;
};

/** State for Run around blocks: which block is open, the plan (spares can be swapped in), taps and reskins. */
export function useBlockRun(run: RunData | undefined, ctx: Ctx) {
  const [plan, setPlan] = useState(() => run?.plan ?? { order: [], spares: [], reveals: [] });
  const [taps, setTaps] = useState<OutcomeTap[]>(run?.taps ?? []);
  const [reskins, setReskins] = useState<Record<string, Reskin>>(run?.reskins ?? {});
  const byId = useMemo(() => new Map((run?.blocks ?? []).map((b) => [b.id, b])), [run?.blocks]);
  const tonight = useMemo(() => plan.order.map((id) => byId.get(id)).filter((b): b is RunBlock => !!b), [plan.order, byId]);
  const spares = useMemo(() => plan.spares.map((id) => byId.get(id)).filter((b): b is RunBlock => !!b), [plan.spares, byId]);
  // Start on a block that actually loaded: an archived or deleted one drops out of `tonight`.
  const [current, setCurrent] = useState<string | null>(() => {
    const loaded = new Set((run?.blocks ?? []).map((b) => b.id));
    const order = plan.order.filter((id) => loaded.has(id));
    const last = [...(run?.taps ?? [])].reverse().find((t) => order.includes(t.blockId));
    return last?.blockId ?? order[0] ?? null;
  });
  // A refresh (e.g. after Prep is edited in the Run viewer) brings a new plan, taps and reskins: take them,
  // and move off the open block if it left tonight's list.
  const [seen, setSeen] = useState(run);
  if (run !== seen) {
    setSeen(run);
    if (run?.plan !== seen?.plan) setPlan(run?.plan ?? { order: [], spares: [], reveals: [] });
    if (run?.taps !== seen?.taps) setTaps(run?.taps ?? []);
    if (run?.reskins !== seen?.reskins) setReskins(run?.reskins ?? {});
  }
  const valid = current && tonight.some((b) => b.id === current) ? current : (tonight[0]?.id ?? null);
  if (valid !== current) setCurrent(valid);
  const block = current ? byId.get(current) ?? null : null;
  // A reskin shows its name, read-aloud and lines in place of the block's own.
  const shown = block && reskinned(block, reskins);
  return { enabled: tonight.length > 0, plan, setPlan, taps, setTaps, reskins, setReskins, tonight, spares, current, setCurrent, block: shown, byId, ctx, aiReady: !!run?.aiReady };
}
export type BlockRunState = ReturnType<typeof useBlockRun>;

const label = (b: Pick<RunBlock, "type" | "variant" | "job">) =>
  [blockType(b.type)?.label, blockVariant(b.type, b.variant)?.label, blockJob(b.job)?.label].filter(Boolean).join(" · ");

/** The block as text for the AI: everything Run knows about it, DM notes included. */
export function blockText(b: RunBlock | null): string {
  if (!b) return "";
  const lines = [`${b.name} (${label(b)})`, b.summary, ...Object.entries(b.fields).filter(([k, v]) => v.trim() && !["block_type", "variant", "job"].includes(k)).map(([k, v]) => (k === "scene" ? `sections:\n${sceneText(readScene(v))}` : `${k}: ${v}`))];
  return lines.filter(Boolean).join("\n").slice(0, 6000);
}

/** Left column on a laptop: tonight's blocks in order. Spares are in Off script → Spare blocks. */
export function TonightList({ s, spots }: { s: BlockRunState; /** Guided Run: the open block's numbered spots, like a book's contents. */ spots?: boolean }) {
  const tapped = new Set(s.taps.map((t) => t.blockId));
  return (
    <nav aria-label="Tonight's blocks" className="flex flex-col gap-4">
      <section className="flex flex-col gap-1.5">
        <h2 className="eyebrow">Tonight</h2>
        <ol className="flex flex-col gap-1">
          {s.tonight.map((b, i) => {
            const on = b.id === s.current;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  aria-current={on ? "step" : undefined}
                  onClick={() => s.setCurrent(b.id)}
                  className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors ${on ? "border-accent bg-accent-soft" : "border-transparent hover:border-border hover:bg-surface"}`}
                >
                  <span aria-hidden className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full font-mono text-xs ${tapped.has(b.id) ? "bg-accent text-accent-text" : on ? "bg-surface text-accent" : "bg-surface-2 text-muted"}`}>
                    {tapped.has(b.id) ? "✓" : i + 1}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className={`font-medium ${on ? "text-text" : ""}`}>{s.reskins[b.id]?.name || b.name}</span>
                    <span className="truncate text-xs text-muted">{label(b)}</span>
                  </span>
                </button>
                {spots && on && <BlockContents b={b} />}
              </li>
            );
          })}
        </ol>
      </section>
      {/* Spares live in Off script's Spare blocks tab, right below (note on #400). */}
    </nav>
  );
}

/** The open block's parts, as links that scroll the guide: arriving, each numbered spot, outcomes. */
function BlockContents({ b }: { b: RunBlock }) {
  const scene = readScene(b.fields.scene);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
  const link = "flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-sm text-muted hover:bg-surface hover:text-text";
  return (
    <ul aria-label={`Parts of ${b.name}`} className="mt-1 mb-1 ml-7 flex flex-col">
      {scene.sections.map((x, k) => (
        <li key={k}>
          <button type="button" className={link} onClick={() => go(`spot-${k + 1}`)}>
            <span aria-hidden className="grid size-4 shrink-0 place-items-center rounded-full border border-current text-[10px] font-bold">{k + 1}</span>
            <span className="truncate">{x.name}</span>
          </button>
        </li>
      ))}
      <li>
        <button type="button" className={link} onClick={() => go("outcomes")}>
          Outcomes
        </button>
      </li>
    </ul>
  );
}

/** Phone: tonight's blocks as a dropdown (more than 3 options, so not chips). */
export function TonightPicker({ s }: { s: BlockRunState }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      <span className="eyebrow">Block in play</span>
      <select className={select} value={s.current ?? ""} onChange={(e) => s.setCurrent(e.target.value)}>
        {s.tonight.map((b, i) => (
          <option key={b.id} value={b.id}>
            {i + 1}. {s.reskins[b.id]?.name || b.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The block in play, big: read-aloud, NPC lines, secret and outcomes that move to the next block. */
export function BlockFocus({
  s,
  resolve,
  look = "a",
  fit,
  book,
}: {
  s: BlockRunState;
  resolve: ReturnType<typeof makeResolver>;
  look?: BlockLook;
  /** Laptop: fill the given height, scroll the middle, keep outcomes in view. */
  fit?: boolean;
  /** Guided Run (#464): the block reads top to bottom like a published adventure. `after` goes before the outcomes. */
  book?: { after?: ReactNode };
}) {
  const b = s.block;
  const [twists, setTwists] = useState<{ busy: boolean; ideas: TableIdea[]; error: string; open: boolean; for?: string }>({ busy: false, ideas: [], error: "", open: false });
  const [note, setNote] = useState<{ at: string; text: string; saved: boolean } | null>(null);
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"lines" | "secret" | "outcomes">("outcomes");
  const kit = b ? sceneKit(b) : {};
  const [kitOn, setKitOn] = useState<{ id: string; kit: SceneKit } | null>(null);
  if (!b) return null;
  const i = s.tonight.findIndex((x) => x.id === b.id);
  const outcomes = parseOutcomes(b.fields.outcomes, b.id, s.tonight);
  const lines = parseNpcLines(b.fields.npc_lines);
  const scene = readScene(b.fields.scene);
  const tapsHere = s.taps.filter((t) => t.blockId === b.id);

  const tap = async (outcome: string, next: string | null) => {
    setMsg("");
    try {
      const r = await s.ctx.api.saveTap({ sessionId: s.ctx.sessionId, blockId: b.id, blockName: b.name, outcome });
      s.setTaps((all) => [...all, r.tap]);
      s.ctx.onEvent(r.event);
      setNote({ at: r.tap.at, text: "", saved: false });
      if (next) s.setCurrent(next);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't save that outcome.");
    }
  };

  const setScene = () => {
    if (kit.music) requestMood(kit.music);
    if (kit.picture) {
      if (kit.picture.startsWith("/")) s.ctx.openView(kit.picture);
      else window.dispatchEvent(new CustomEvent(TV_SHOW_EVENT, { detail: { mode: "image", src: kit.picture, caption: b.name } }));
    }
    setKitOn({ id: b.id, kit });
  };

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-accent">
          Block {i + 1} of {s.tonight.length}
          <span className="rounded-full bg-surface/70 px-2 py-0.5 font-medium text-text">{label(b)}</span>
          {s.reskins[b.id] && <span className="font-normal text-muted italic">reskinned for tonight</span>}
          {fit && (
            <span className="flex items-center gap-1">
              <button type="button" aria-label="Back a block" title="Back a block" disabled={i <= 0} onClick={() => s.setCurrent(s.tonight[i - 1]?.id ?? null)} className="grid size-7 place-items-center rounded-md border border-border bg-surface text-text hover:border-accent disabled:opacity-40">
                ←
              </button>
              <button type="button" aria-label="Skip ahead" title="Skip ahead" disabled={i >= s.tonight.length - 1} onClick={() => s.setCurrent(s.tonight[i + 1]?.id ?? null)} className="grid size-7 place-items-center rounded-md border border-border bg-surface text-text hover:border-accent disabled:opacity-40">
                →
              </button>
            </span>
          )}
          {fit && kitOn && <AmbientPlayer kit={kitOn.kit} onStop={() => setKitOn(null)} />}
        </p>
        <h2 className={`text-2xl leading-tight font-semibold text-balance ${fit ? "" : "sm:text-3xl"}`}>{b.name}</h2>
        {(b.fields.goal || b.summary) && <p className="max-w-prose text-base text-muted">{b.fields.goal || b.summary}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {/* Twist lives on the block itself so it's found at a glance (note on #343). Linkable as #twist. */}
        <button
          id="twist"
          type="button"
          className="inline-flex min-h-11 shrink-0 scroll-mt-24 items-center gap-1.5 rounded-md bg-lifeline px-3 text-sm font-semibold text-lifeline-text hover:opacity-90 disabled:opacity-60 sm:min-h-9"
          disabled={twists.busy}
          title="3 reveals or complications for this block, from your secrets and open threads"
          onClick={async () => {
            if (!s.aiReady) return setTwists({ busy: false, ideas: [], error: "", open: true, for: b.id });
            setTwists({ busy: true, ideas: [], error: "", open: true, for: b.id });
            const r = await s.ctx.api.twistIdeas({ worldId: s.ctx.worldId, campaignId: s.ctx.campaignId, block: blockText(s.block) });
            setTwists(r.ok ? { busy: false, ideas: r.ideas, error: "", open: true, for: b.id } : { busy: false, ideas: [], error: r.error, open: true, for: b.id });
          }}
        >
          <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="currentColor">
            <path d="M8 1l1.6 4.4L14 7l-4.4 1.6L8 13l-1.6-4.4L2 7l4.4-1.6z" />
          </svg>
          {twists.busy ? "Finding twists…" : "Twist"}
        </button>
        {hasKit(kit) && (
          <button type="button" className={button} onClick={setScene} title={kitTitle(kit)}>
            <svg aria-hidden viewBox="0 0 16 16" className="mr-1.5 size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 13h12M3 13V6l5-3 5 3v7M6.5 13V9h3v4" />
            </svg>
            Set the scene
          </button>
        )}
      </div>
    </div>
  );

  const readAloud = b.fields.read_aloud?.trim() ? (
    <section aria-label="Read aloud" className="flex flex-col gap-1">
      <h3 className="eyebrow">Read aloud</h3>
      <blockquote className={`max-w-prose border-l-2 border-accent/50 pl-4 font-display text-lg leading-relaxed text-pretty ${fit ? "" : "sm:text-xl"}`}>
        <Markdown text={b.fields.read_aloud} resolve={resolve} />
      </blockquote>
    </section>
  ) : (
    <WriteReadAloud key={b.id} s={s} book={!!book} />
  );

  const npc = lines.length > 0 && (
    <section aria-label="NPC lines" className="flex flex-col gap-1.5">
      <h3 className="eyebrow">NPC lines</h3>
      <ul className="flex flex-col gap-1.5">
        {lines.map((l, k) => (
          <li key={k} className="text-base leading-snug">
            {l.who && (l.whoId ? <button type="button" onClick={() => s.ctx.openView(`/w/${s.ctx.worldId}/lore/${l.whoId}`)} className="font-semibold text-accent hover:underline">{l.who}</button> : <span className="font-semibold">{l.who}</span>)}
            {l.who && <span className="text-muted">: </span>}
            <span className="font-display italic">&ldquo;{l.line}&rdquo;</span>
          </li>
        ))}
      </ul>
    </section>
  );

  const secret = b.fields.secret?.trim() && (
    <section aria-label="Secret" className="flex flex-col gap-1 rounded-lg border border-dm-only-line bg-dm-only-soft p-3">
      <h3 className="eyebrow text-dm-only">Secret · DM only</h3>
      <div className="text-sm leading-relaxed">
        <Markdown text={b.fields.secret} resolve={resolve} />
      </div>
    </section>
  );

  const outs = (
    <section aria-label="Outcomes" className="flex flex-col gap-2">
      <h3 className="eyebrow">Outcomes · tap what happened</h3>
      {outcomes.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => tap("Done", s.tonight[i + 1]?.id ?? null)}>
            {s.tonight[i + 1] ? `Done, next: ${s.tonight[i + 1].name}` : "Done"}
          </button>
        </div>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]">
          {outcomes.map((o, k) => (
            <li key={k}>
              <button type="button" onClick={() => tap(o.text, o.next)} className="flex h-full w-full flex-col items-start gap-0.5 rounded-lg border border-border bg-surface px-3 py-2.5 text-left text-sm transition-colors hover:border-accent hover:bg-accent-soft">
                <span className="font-medium">{o.text}</span>
                <span className="text-xs text-muted">{o.nextName ? `→ ${s.reskins[o.next ?? ""]?.name || o.nextName}` : "→ end of tonight's blocks"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {note && !note.saved && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!note.text.trim()) return setNote(null);
            const all = await s.ctx.api.noteTap({ sessionId: s.ctx.sessionId, at: note.at, note: note.text });
            s.setTaps(all);
            setNote({ ...note, saved: true });
          }}
        >
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="shrink-0 text-muted">Bookmarked. Note?</span>
            <input className={input} value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} placeholder="Optional: what made it memorable" />
          </label>
          <button className={buttonQuiet}>Save note</button>
        </form>
      )}
      {tapsHere.length > 0 && (
        <p className="text-xs text-muted">
          Tapped here: {tapsHere.map((t) => `${t.outcome} (${new Date(t.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })})`).join(", ")}
        </p>
      )}
      {msg && (
        <p role="alert" className="text-sm text-bad">
          {msg}
        </p>
      )}
    </section>
  );

  const details = (
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      {[
        // The variant's own questions (e.g. a boss's arena and halfway twist), then the shared fields.
        ...(blockVariant(b.type, b.variant)?.questions ?? []).map((q) => [q.label, b.fields[questionKey(b.type, b.variant, q.key)]]),
        ["What's going on", b.fields.situation],
        ["Arriving", b.fields.arrival],
        ["Tension", b.fields.tension],
        ["Look closer", book ? "" : b.fields.look_closer],
        ["Who's here", b.fields.cast],
        ["Foes", b.fields.foes],
        ["Handout or puzzle", b.fields.handout],
        ["Rewards", b.fields.reward],
      ]
        .filter(([, v]) => v?.trim())
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-medium text-muted">{k}</dt>
            <dd>
              <Markdown text={v!.includes("\n") ? v!.split("\n").map((l) => (!l.trim() ? "" : /^[-*] /.test(l.trim()) ? l.trim() : `- ${l.trim()}`)).join("\n") : v!} resolve={resolve} className={v!.includes("\n") ? "" : "inline"} />
            </dd>
          </div>
        ))}
    </dl>
  );

  const nav = !fit && (
    <div className="flex items-center justify-between gap-2 border-t border-border pt-3 text-sm">
      <button type="button" className={buttonQuiet} disabled={i <= 0} onClick={() => s.setCurrent(s.tonight[i - 1]?.id ?? null)}>
        ← Back a block
      </button>
      {kitOn && <AmbientPlayer kit={kitOn.kit} onStop={() => setKitOn(null)} />}
      <button type="button" className={buttonQuiet} disabled={i >= s.tonight.length - 1} onClick={() => s.setCurrent(s.tonight[i + 1]?.id ?? null)}>
        Skip ahead →
      </button>
    </div>
  );

  const twistPanel = twists.open && twists.for === b.id && !twists.busy && (
    <section aria-label="Twists" className="flex flex-col gap-2 rounded-lg border border-lifeline/40 bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="eyebrow text-lifeline">Twists for this block</h3>
        <button type="button" onClick={() => setTwists((t) => ({ ...t, open: false }))} className="min-h-8 rounded-md px-2 text-xs text-muted hover:bg-surface-2">
          Close
        </button>
      </div>
      {!s.aiReady && (
        <p className="text-sm">
          Twist uses the AI assistant, which is off.{" "}
          <a href="/ai" className="font-medium text-accent underline">
            Turn it on
          </a>
          , then press Twist again.
        </p>
      )}
      {twists.error && <p role="alert" className="text-xs text-bad">{twists.error}</p>}
      {twists.ideas.length > 0 && (
        <>
          <p className="text-xs text-muted">Pick one and work it into this block right now: read it out or have an NPC make it happen. Press Use this so it lands in tonight&apos;s session log, which the After the session recap reads.</p>
          <Ideas ideas={twists.ideas} s={s} label="twist" prefix={`Twist in ${s.reskins[b.id]?.name || b.name}`} />
        </>
      )}
    </section>
  );

  const shell = `flex flex-col rounded-xl border border-accent/25 bg-accent-soft p-4 ${fit ? "h-full min-h-0 gap-3 overflow-y-auto overscroll-contain" : "gap-4 sm:p-5"}`;
  // On a laptop the card fills its share of the screen: the middle scrolls, outcomes stay in view.
  // On a short screen the middle keeps at least 7rem and the whole card scrolls instead.
  const body = (children: ReactNode) => (fit ? <div className="relative -mx-1 flex min-h-28 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-1">{children}</div> : children);
  // Laptop: open twists take the whole middle of the card (outcomes return on Close), so the ideas aren't squeezed (note on #388).
  const twistTakesOver = fit && !!twistPanel;
  const main = (children: ReactNode) => body(twistTakesOver ? twistPanel : children);
  const outsShown = twistTakesOver ? null : outs;
  if (book) {
    const arriving = b.fields.read_aloud?.trim() ? (
      <section aria-label="Read aloud" className="ra-box text-lg">
        <p className="ra-label">Read aloud · arriving</p>
        <Markdown text={b.fields.read_aloud} resolve={resolve} />
      </section>
    ) : (
      <WriteReadAloud key={b.id} s={s} book={!!book} />
    );
    const closer = b.fields.look_closer?.trim() && (
      <section aria-label="If they look closer" className="ra-box closer">
        <p className="ra-label">If they look closer</p>
        <Markdown text={b.fields.look_closer} resolve={resolve} />
      </section>
    );
    return (
      <article aria-label="Block in play" className="flex flex-col gap-5" data-look="book">
        {header}
        {/* Set the scene's ambient sound plays here in the guide (Codex on #527). */}
        {kitOn && <AmbientPlayer kit={kitOn.kit} onStop={() => setKitOn(null)} />}
        {twistPanel}
        {scene.sections.length ? (
          <SceneSections key={b.id} scene={scene} all readAloud={<>{arriving}{closer}</>} openEntry={(id) => s.ctx.openView(`/w/${s.ctx.worldId}/lore/${id}`)} />
        ) : (
          <>
            {arriving}
            {closer}
          </>
        )}
        {npc}
        {secret}
        {details}
        {book.after}
        <div id="outcomes" className="scroll-mt-4 border-t border-border pt-4">
          {outs}
        </div>
      </article>
    );
  }
  if (look === "b") {
    return (
      <article aria-label="Block in play" className={shell} data-look="b">
        {header}
        {main(<>
        {twistPanel}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            {readAloud}
            {npc}
          </div>
          <div className="flex flex-col gap-4">
            {secret}
            {details}
          </div>
        </div>
        </>)}
        {outsShown}
        {nav}
      </article>
    );
  }
  if (look === "c") {
    const tabs = [
      ["outcomes", "Outcomes"],
      ...(lines.length ? [["lines", "NPC lines"]] : []),
      ...(b.fields.secret?.trim() ? [["secret", "Secret"]] : []),
    ] as [typeof tab, string][];
    const t = tabs.some(([k]) => k === tab) ? tab : "outcomes";
    return (
      <article aria-label="Block in play" className={shell} data-look="c">
        {header}
        {twistPanel}
        {readAloud}
        <div role="tablist" aria-label="Block parts" className="flex gap-1 border-b border-border">
          {tabs.map(([k, l]) => (
            <button key={k} role="tab" type="button" aria-selected={t === k} onClick={() => setTab(k)} className={`-mb-px min-h-10 border-b-2 px-3 text-sm ${t === k ? "border-accent font-semibold" : "border-transparent text-muted hover:text-text"}`}>
              {l}
            </button>
          ))}
        </div>
        {t === "outcomes" && outs}
        {t === "lines" && npc}
        {t === "secret" && secret}
        {details}
        {nav}
      </article>
    );
  }
  if (scene.sections.length) {
    // Scene-like block (#400): map on top, read-aloud under it, then the sections to move through.
    return (
      <article aria-label="Block in play" className={shell} data-look="a" data-scene>
        {header}
        {main(<>
          {twistPanel}
          <SceneSections key={b.id} scene={scene} readAloud={readAloud} fit={fit} openEntry={(id) => s.ctx.openView(`/w/${s.ctx.worldId}/lore/${id}`)} />
          {npc}
          {secret}
          {details}
        </>)}
        {outsShown}
        {nav}
      </article>
    );
  }
  return (
    <article aria-label="Block in play" className={shell} data-look="a">
      {header}
      {main(<>
        {twistPanel}
        {readAloud}
        {npc}
        {secret}
        {details}
      </>)}
      {outsShown}
      {nav}
    </article>
  );
}

function kitTitle(k: SceneKit) {
  return ["Applies:", k.music && `music (${k.music})`, k.sound && "ambient sound", k.picture && "TV picture"].filter(Boolean).join(" ");
}

/** The scene kit's ambient sound, playing until stopped. Embeds for YouTube and Spotify. */
function AmbientPlayer({ kit, onStop }: { kit: SceneKit; onStop: () => void }) {
  const src = audioSource(kit.sound);
  const ref = useRef<HTMLAudioElement>(null);
  const file = src && (src.kind === "file" || (src.kind === "tabletopaudio" && src.file)) ? (src as { file: string }).file : null;
  useEffect(() => {
    ref.current?.play().catch(() => {});
  }, [file]);
  return (
    <span role="status" className="flex min-w-0 items-center gap-2 text-xs text-muted">
      <span className="truncate">Scene set{kit.music ? ` · ${kit.music} music` : ""}{kit.sound ? " · ambient on" : ""}{kit.picture ? " · picture on TV" : ""}</span>
      {file && <audio ref={ref} src={file} loop />}
      {src && !file && (src.kind === "youtube" || src.kind === "spotify") && <iframe src={src.embed} title="Ambient sound" allow="autoplay; encrypted-media" className="h-10 w-28 rounded border-0" />}
      {src && (src.kind === "link" || (src.kind === "tabletopaudio" && !file)) && (
        <a href={src.url} target="_blank" rel="noreferrer" className="underline">
          Open sound
        </a>
      )}
      {kit.sound && (
        <button type="button" onClick={onStop} className="rounded px-1.5 underline hover:text-text">
          Stop
        </button>
      )}
    </span>
  );
}

/** Lore moments (right rail): planned reveals first, then 2–3 fitting links. Twist is on the block card. */
export function LoreMoments({ s, index, events, onSecretTold }: { s: BlockRunState; index: SearchEntry[]; events: EventRow[]; onSecretTold: (r: PlannedReveal) => Promise<void> }) {
  const done = useMemo(() => {
    const out = new Set<string>();
    s.plan.reveals.forEach((r, i) => {
      const key = r.secretId ?? `${r.blockId}:${i}`;
      if (events.some((e) => e.kind === "reveal" && ((r.secretId && e.entity_id === r.secretId) || (r.text && e.text.includes(r.text))))) out.add(key);
    });
    return out;
  }, [events, s.plan.reveals]);
  const due = dueReveals(s.plan.reveals, s.plan.order, s.current, done);
  const links = s.block ? fittingLinks(s.block, index) : [];
  const name = (id?: string) => (id ? index.find((e) => e.id === id)?.name : undefined);

  return (
    <section aria-labelledby="lore-moments-h" className="flex flex-col gap-3">
      <h2 id="lore-moments-h" className="eyebrow">
        Lore moments
      </h2>
      {due.length > 0 && (
        <ul aria-label="Planned reveals" className="flex flex-col gap-2">
          {due.map((r) => (
            <li key={r.key} className="flex flex-col gap-1.5 rounded-lg border border-dm-only-line bg-dm-only-soft p-2.5 text-sm">
              <span className="text-xs font-semibold text-dm-only">{r.overdue ? "Planned reveal, overdue" : "Planned reveal, due now"}</span>
              <span>{r.text || name(r.secretId)}</span>
              <span className="flex flex-wrap gap-1.5">
                <button type="button" className="min-h-8 rounded border border-border bg-surface px-2 text-xs" onClick={() => onSecretTold(r)}>
                  Told them
                </button>
                {r.secretId && shareable(s, index.find((e) => e.id === r.secretId)) && <RevealButton s={s} entityId={r.secretId} name={name(r.secretId) ?? "the secret"} />}
              </span>
            </li>
          ))}
        </ul>
      )}
      {links.length > 0 && (
        <ul aria-label="Fits this block" className="flex flex-col gap-1">
          {links.map((e) => (
            <li key={e.id} className="flex items-center gap-1.5 text-sm">
              <button type="button" onClick={() => s.ctx.openView(`/w/${s.ctx.worldId}/lore/${e.id}`)} className="flex min-w-0 flex-1 flex-col rounded-md px-1 py-1 text-left hover:bg-surface">
                <span className="truncate font-medium text-accent">{e.name}</span>
                {e.summary && <span className="truncate text-xs text-muted">{e.summary}</span>}
              </button>
              {shareable(s, e) && <RevealButton s={s} entityId={e.id} name={e.name} small />}
            </li>
          ))}
        </ul>
      )}
      {!due.length && !links.length && (
        <p className="text-xs text-muted">
          Nothing linked to this block yet. Try{" "}
          <a href="#twist" className="font-medium text-lifeline underline">
            Twist
          </a>{" "}
          on the block card.
        </p>
      )}
    </section>
  );
}

/** Reveal: the entry shows up in the players' wiki and pops up on their phones. */
/** Players only see entries of this campaign or of the whole world (player_wiki), so Reveal is offered only for those. */
function shareable(s: BlockRunState, e?: { campaign_id?: string | null }) {
  return !!e && (!e.campaign_id || e.campaign_id === s.ctx.campaignId);
}

/** Reveal for any looked-up entry this campaign can share (the guide's Look up pins, Codex on #527). */
export function PinReveal({ s, e }: { s: BlockRunState; e: { id: string; name: string; campaign_id?: string | null } }) {
  return shareable(s, e) ? <RevealButton s={s} entityId={e.id} name={e.name} small /> : null;
}

export function RevealButton({ s, entityId, name, small }: { s: BlockRunState; entityId: string; name: string; small?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [n, setN] = useState(0);
  return (
    <button
      type="button"
      disabled={state === "busy"}
      aria-label={`Reveal ${name} to players`}
      title={state === "done" ? `Shown to ${n} player${n === 1 ? "" : "s"}; it's in their wiki now` : "Show on player phones and add to their wiki"}
      onClick={async () => {
        setState("busy");
        try {
          const r = await s.ctx.api.revealToPlayers({ sessionId: s.ctx.sessionId, entityId });
          s.ctx.onEvent(r.event);
          if (r.secret) s.ctx.onSecretRevealed?.(entityId);
          setN(r.players);
          setState("done");
        } catch {
          setState("error");
        }
      }}
      className={`min-h-8 shrink-0 rounded border px-2 text-xs font-medium ${state === "done" ? "border-accent bg-accent-soft text-accent" : state === "error" ? "border-bad text-bad" : "border-border bg-surface hover:border-accent"} ${small ? "" : ""}`}
    >
      {state === "busy" ? "Revealing…" : state === "done" ? "Revealed ✓" : state === "error" ? "Try again" : "Reveal"}
    </button>
  );
}

/** AI ideas (Twist, Players did…). "Use this" writes the idea into tonight's session log (Notes tab), so it's remembered after the session (note on #388). */
const without = (e: Record<number, string>, k: number) => Object.fromEntries(Object.entries(e).filter(([i]) => Number(i) !== k));

function Ideas({ ideas, s, label, prefix }: { ideas: TableIdea[]; s: BlockRunState; label: string; prefix: string }) {
  const [logged, setLogged] = useState<Set<number>>(new Set());
  // Card #426: an idea can be changed before it goes in the log.
  const [edits, setEdits] = useState<Record<number, string>>({});
  // The edited text that went in the log, shown on the card instead of the AI's words.
  const [used, setUsed] = useState<Record<number, string>>({});
  const use = async (k: number, text: string, edited: boolean) => {
    setLogged((all) => new Set(all).add(k));
    if (edited) setUsed((u) => ({ ...u, [k]: text }));
    setEdits((e) => without(e, k));
    try {
      await s.ctx.log(`${prefix}: ${text}`);
    } catch {
      setLogged((all) => {
        const next = new Set(all);
        next.delete(k);
        return next;
      });
      // Put the edit back so a retry logs what the DM wrote (review on #490).
      if (edited) {
        setUsed((u) => without(u, k));
        setEdits((e) => ({ ...e, [k]: text }));
      }
    }
  };
  return (
    <ol className="flex flex-col gap-2">
      {ideas.map((x, k) => {
        const editing = edits[k] !== undefined && !logged.has(k);
        return (
          <li key={k} className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-2.5 text-sm">
            {editing ? (
              <AutoBox value={edits[k]} onChange={(v) => setEdits((e) => ({ ...e, [k]: v }))} label={`Edit ${label}: ${x.title}`} autoFocus onEnter={() => edits[k].trim() && use(k, edits[k].trim(), true)} onEscape={() => setEdits((e) => without(e, k))} />
            ) : used[k] !== undefined ? (
              <span className="leading-snug">{used[k]}</span>
            ) : (
              <>
                <span className="font-semibold">{x.title}</span>
                <span className="leading-snug">{x.say}</span>
              </>
            )}
            {x.ties && <span className="text-xs text-muted">Uses: {x.ties}</span>}
            <span className="mt-1 flex flex-wrap items-center gap-1">
              <button
                type="button"
                disabled={logged.has(k) || (editing && !edits[k].trim())}
                aria-label={logged.has(k) ? `${x.title}: in tonight's log` : `Use this ${label}: ${x.title}`}
                title={logged.has(k) ? "Saved to tonight's session log (Notes tab)" : "Saves it to tonight's session log (Notes tab) so the recap remembers it"}
                className={`inline-flex min-h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold disabled:opacity-60 ${logged.has(k) ? "border-accent/40 bg-accent-soft text-accent" : "border-accent text-accent hover:bg-accent-soft"}`}
                onClick={() => (editing ? use(k, edits[k].trim(), true) : use(k, `${x.title}. ${x.say}`, false))}
              >
                {logged.has(k) ? "✓ In tonight's log" : "Use this"}
              </button>
              {!logged.has(k) &&
                (editing ? (
                  <button type="button" onClick={() => setEdits((e) => without(e, k))} className="min-h-8 rounded-md px-2 text-xs text-muted hover:bg-surface-2">
                    Cancel
                  </button>
                ) : (
                  <button type="button" onClick={() => setEdits((e) => ({ ...e, [k]: `${x.title}. ${x.say}` }))} aria-label={`Edit ${label}: ${x.title}`} className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-accent">
                    <PencilIcon /> Edit
                  </button>
                ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

type OffTab = "did" | "spares" | "details";

/**
 * Off script! (Stage 4): one panel, three tabs. "Players did…" asks the AI for 3 lore-fit
 * responses; "Spare blocks" swaps a spare in (optionally reskinned); "Instant details" is the
 * table lifeline (NPC, place, rumor…).
 */
export function OffScriptPanel({ s, details, onLog }: { s: BlockRunState; details: ReactNode; onLog: (text: string) => Promise<void> }) {
  const [tab, setTab] = useState<OffTab>("did");
  const [did, setDid] = useState("");
  const [ideas, setIdeas] = useState<{ busy: boolean; list: TableIdea[]; error: string }>({ busy: false, list: [], error: "" });
  const [reskin, setReskin] = useState<{ id: string; busy: boolean; value?: Reskin; error?: string } | null>(null);
  const TABS: [OffTab, string][] = [
    ["did", "Players did…"],
    ["spares", `Spare blocks${s.spares.length ? ` (${s.spares.length})` : ""}`],
    ["details", "Instant details"],
  ];
  const swap = async (id: string, rs?: Reskin) => {
    const next = await s.ctx.api.swapSpare({ sessionId: s.ctx.sessionId, spareId: id, currentId: s.current });
    if (rs) {
      await s.ctx.api.saveReskin({ sessionId: s.ctx.sessionId, blockId: id, reskin: rs });
      s.setReskins((all) => ({ ...all, [id]: rs }));
    }
    s.setPlan((p) => ({ ...p, ...next }));
    s.setCurrent(id);
    setReskin(null);
    await onLog(`Swapped in ${rs?.name || s.byId.get(id)?.name || "a spare block"}`);
  };
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Off script" className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-9 min-w-0 rounded-md px-1 py-1 text-xs leading-tight font-medium text-balance ${tab === k ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === "did" && (
        <form
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (did.trim().length < 3) return;
            setIdeas({ busy: true, list: [], error: "" });
            const r = await s.ctx.api.offScriptIdeas({ worldId: s.ctx.worldId, campaignId: s.ctx.campaignId, block: blockText(s.block), did });
            setIdeas(r.ok ? { busy: false, list: r.ideas, error: "" } : { busy: false, list: [], error: r.error });
          }}
        >
          <label className="flex flex-col gap-1 text-sm font-medium">
            What did the players do?
            <textarea rows={2} className={textarea} value={did} onChange={(e) => setDid(e.target.value)} placeholder="They set the warehouse on fire and ran" />
          </label>
          <button className={button} disabled={!s.aiReady || ideas.busy || did.trim().length < 3}>
            {ideas.busy ? "Thinking…" : "3 ways the world responds"}
          </button>
          {!s.aiReady && <p className="text-xs text-muted">Turn on AI in Settings to use this. Instant details work without it.</p>}
          {ideas.error && <p role="alert" className="text-xs text-bad">{ideas.error}</p>}
          {ideas.list.length > 0 && <Ideas ideas={ideas.list} s={s} label="response" prefix="Off script" />}
        </form>
      )}
      {tab === "spares" && (
        <div className="flex flex-col gap-2">
          {s.spares.length === 0 && <p className="text-sm text-muted">No spare blocks tonight. Pick 1 or 2 in Prep&apos;s Lock in step.</p>}
          {s.spares.map((b) => (
            <div key={b.id} className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-2.5 text-sm">
              <span className="font-semibold">{b.name}</span>
              <span className="text-xs text-muted">{label(b)}</span>
              {b.summary && <span className="leading-snug">{b.summary}</span>}
              {reskin?.id === b.id && reskin.value && (
                // Card #426: the reskin is the DM's to change before it's swapped in.
                <div className="flex flex-col gap-1.5 rounded-md border border-accent/30 bg-accent-soft p-2">
                  <span className="text-xs font-semibold text-accent">Reskinned (change anything before you swap it in)</span>
                  <input value={reskin.value.name} onChange={(e) => setReskin({ ...reskin, value: { ...reskin.value!, name: e.target.value.slice(0, 200) } })} aria-label="Reskinned name" className={`${input} sm:text-sm font-semibold`} />
                  <AutoBox value={reskin.value.read_aloud} onChange={(v) => setReskin({ ...reskin, value: { ...reskin.value!, read_aloud: v } })} label="Reskinned read-aloud" />
                  <AutoBox value={reskin.value.npc_lines} onChange={(v) => setReskin({ ...reskin, value: { ...reskin.value!, npc_lines: v } })} label="Reskinned NPC lines" />
                </div>
              )}
              {reskin?.id === b.id && reskin.error && <span role="alert" className="text-xs text-bad">{reskin.error}</span>}
              <span className="flex flex-wrap gap-1.5">
                <button type="button" className={buttonQuiet} onClick={() => swap(b.id, reskin?.id === b.id ? reskin.value : undefined)}>
                  {reskin?.id === b.id && reskin.value ? "Swap in reskinned" : "Swap in now"}
                </button>
                <button
                  type="button"
                  className={buttonQuiet}
                  disabled={!s.aiReady || (reskin?.id === b.id && reskin.busy)}
                  title={s.aiReady ? "Rewrite it to fit where the party is" : "Turn on AI in Settings to reskin"}
                  onClick={async () => {
                    setReskin({ id: b.id, busy: true });
                    const r = await s.ctx.api.reskinSpare({ worldId: s.ctx.worldId, campaignId: s.ctx.campaignId, block: blockText(s.block), spare: blockText(b), where: blockText(s.block) });
                    setReskin(r.ok ? { id: b.id, busy: false, value: r.reskin } : { id: b.id, busy: false, error: r.error });
                  }}
                >
                  {reskin?.id === b.id && reskin.busy ? "Reskinning…" : "Reskin"}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
      {tab === "details" && details}
    </div>
  );
}

/** Wiki pop-up: search any entry mid-session; it opens beside Run, and can be revealed. */
export function WikiPop({ s, index }: { s: BlockRunState; index: SearchEntry[] }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return index
      .filter((e) => e.type !== "inbox" && (e.name.toLowerCase().includes(t) || e.aliases.some((a) => a.toLowerCase().includes(t))))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(t)) - Number(!b.name.toLowerCase().startsWith(t)) || a.name.localeCompare(b.name))
      .slice(0, 6);
  }, [q, index]);
  return (
    <section aria-label="Wiki" className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="eyebrow">Wiki</span>
        <input type="search" className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Look up any entry" aria-label="Search the wiki" />
      </label>
      {hits.length > 0 && (
        <ul className="flex flex-col">
          {hits.map((e) => (
            <li key={e.id} className="flex items-center gap-1.5">
              <button type="button" onClick={() => s.ctx.openView(`/w/${s.ctx.worldId}/lore/${e.id}`)} className="flex min-w-0 flex-1 items-baseline gap-2 rounded-md px-1 py-1.5 text-left text-sm hover:bg-surface">
                <span className="truncate font-medium">{e.name}</span>
                <span className="shrink-0 text-xs text-muted">{e.type}</span>
              </button>
              {shareable(s, e) && <RevealButton s={s} entityId={e.id} name={e.name} small />}
            </li>
          ))}
        </ul>
      )}
      {q.trim() && hits.length === 0 && <p className="text-xs text-muted">Nothing called that.</p>}
    </section>
  );
}

/**
 * A block with no read-aloud, mid-session (usage test pick, Dec 10): "Write one now" drafts one
 * from the block and the campaign notes. The DM can edit it, then Use it, which saves it to the
 * block so it is there next time too.
 */
/** Read-alouds written in Run this visit, by block id, so going to another block and back keeps them (Codex, PR #581). */
const writtenHere = new Map<string, string>();

function WriteReadAloud({ s, book }: { s: BlockRunState; book: boolean }) {
  const b = s.block;
  const [st, setSt] = useState<{ busy: boolean; draft: string; saved: string; error: string }>(() => ({ busy: false, draft: "", saved: (b && writtenHere.get(b.id)) || "", error: "" }));
  const api = s.ctx.api;
  if (!b) return null;
  if (st.saved)
    return book ? (
      <section aria-label="Read aloud" className="ra-box text-lg">
        <p className="ra-label">Read aloud · arriving</p>
        <p>{st.saved}</p>
      </section>
    ) : (
      <section aria-label="Read aloud" className="flex flex-col gap-1">
        <h3 className="eyebrow">Read aloud</h3>
        <blockquote className="max-w-prose border-l-2 border-accent/50 pl-4 font-display text-lg leading-relaxed text-pretty">{st.saved}</blockquote>
      </section>
    );
  if (!api.readAloudNow) return <p className="text-sm text-muted">No read-aloud yet. Deepen this block in Prep to add one.</p>;
  const write = async () => {
    setSt((x) => ({ ...x, busy: true, error: "" }));
    const r = await api.readAloudNow!({ worldId: s.ctx.worldId, campaignId: s.ctx.campaignId, block: blockText(b) }).catch(() => ({ ok: false as const, error: "Couldn't reach the AI." }));
    setSt((x) => (r.ok ? { ...x, busy: false, draft: r.text } : { ...x, busy: false, error: r.error }));
  };
  const use = async () => {
    const text = st.draft.trim();
    if (!text) return;
    // Only show it as used once it saved; otherwise keep the draft to fix or retry (Codex, PR #581).
    if (!s.ctx.preview && api.saveBlockField) {
      setSt((x) => ({ ...x, busy: true, error: "" }));
      const ok = await api.saveBlockField({ blockId: b.id, key: "read_aloud", value: text }).then(
        () => true,
        () => false,
      );
      if (!ok) return setSt((x) => ({ ...x, busy: false, error: "Couldn't save it. Your draft is still here." }));
    }
    writtenHere.set(b.id, text);
    setSt((x) => ({ ...x, busy: false, saved: text }));
  };
  return (
    <section aria-label="No read-aloud yet" className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">No read-aloud for this block yet.</p>
        {!st.draft && (
          <button type="button" onClick={write} disabled={st.busy} className="inline-flex min-h-9 items-center rounded-md border border-accent px-3 font-semibold text-accent hover:bg-accent-soft disabled:opacity-60">
            {st.busy ? "Writing…" : "Write one now"}
          </button>
        )}
      </div>
      {st.error && (
        <p role="alert" className="text-bad">
          {st.error}{" "}
          {!st.draft && (
            <button type="button" onClick={write} className="font-semibold underline">
              Try again
            </button>
          )}
        </p>
      )}
      {st.draft && (
        <>
          <textarea aria-label="Read-aloud draft" maxLength={4000} value={st.draft} onChange={(e) => setSt((x) => ({ ...x, draft: e.target.value }))} rows={4} className="w-full rounded-md border border-border bg-surface p-2 font-display text-base leading-relaxed" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={use} disabled={st.busy} className="inline-flex min-h-9 items-center rounded-md bg-accent px-3 font-semibold text-accent-text hover:opacity-90 disabled:opacity-60">
              Use it
            </button>
            <button type="button" onClick={write} disabled={st.busy} className="inline-flex min-h-9 items-center rounded-md border border-border px-3 font-medium hover:bg-surface-2 disabled:opacity-60">
              {st.busy ? "Writing…" : "Try another"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

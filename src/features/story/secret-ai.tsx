"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { editHref } from "@/lib/back-path";
import { PencilIcon, useFieldAi } from "@/features/ai/field-ai";
import type { FieldSuggestResult, suggestFields } from "@/features/ai/field-suggest";
import { aiAddSecret } from "./actions";
import { AiAdd } from "./ai-add";
import { CLUES_FOR, IMPORTANCE, LEVELS, parseSecret, secretHint, SECRET_WEIGHT as WEIGHT, type Importance, type Level } from "./ai-parse";

// AI for Secrets and clues (Carter's card #580): secrets that fit the campaign, weighted by how much
// they matter, each with the clues that point to it; and single clues for a secret already written.

const dots = (n: Importance) => (
  <span className="font-mono text-xs tracking-wider text-dm-only" aria-label={IMPORTANCE[n]}>
    {"●".repeat(n)}
    <span className="opacity-30">{"●".repeat(3 - n)}</span>
  </span>
);

/** "Suggest secrets with AI": three secrets with their clues; picking one adds the secret and its clues. */
export function SecretAi({
  worldId,
  campaignId,
  secrets,
  threads,
  call,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  /** Secrets already in the campaign, with how much they matter. */
  secrets: { name: string; importance: number }[];
  threads: string[];
  call?: typeof suggestFields;
  preview?: boolean;
}) {
  const pathname = usePathname();
  const [level, setLevel] = useState<Level>(3);
  const [saving, start] = useTransition();
  const [note, setNote] = useState("");
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const fallback: Importance = level === "mix" ? 2 : level;
  const ai = useFieldAi({
    label: "Secret",
    cta: "Suggest secrets with AI",
    keepOpen: true,
    useLabel: "Add with clues",
    ...(call || preview ? { call: call ?? cannedSecrets() } : {}),
    view: (o) => {
      const s = parseSecret(o, fallback);
      return {
        tag: (
          <span className="mr-2 inline-flex items-center gap-1 text-xs font-semibold text-dm-only">
            {dots(s.importance)} {IMPORTANCE[s.importance]} · {s.clues.length} clue{s.clues.length === 1 ? "" : "s"}
          </span>
        ),
        text: o.replace(/^\s*\(?(key|useful|minor)\)?\s*[:.—–-]\s*/i, ""),
        gist: s.name,
      };
    },
    input: () => ({
      worldId,
      campaignId,
      kind: `Secret (${level === "mix" ? "a mix of Key, Useful and Minor" : IMPORTANCE[level]}) with the clues that point to it`,
      bank: `secret:${campaignId}:${level}`, // per campaign (Codex on #587)
      known: Object.fromEntries(
        [
          ["Secrets already in the campaign", secrets.map((s) => `${s.name} (${IMPORTANCE[(Math.min(3, Math.max(1, s.importance)) as Importance)]})`).join("; ")],
          ["Threads the players are chasing", threads.join("; ")],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => [k, v.slice(0, 2000)]),
      ),
      ask: [{ key: "secret", label: "Secret", hint: secretHint(level), secret: true, long: true }],
    }),
    onPick: (o) => {
      const s = parseSecret(o, fallback);
      setAdded(null);
      if (!s.name) return setNote("That one had no secret in it. Try another.");
      if (preview) return setNote(`Preview: would add “${s.name}” (${IMPORTANCE[s.importance]}) with ${s.clues.length} clues.`);
      setNote("");
      start(async () => {
        try {
          const r = await aiAddSecret({ worldId, campaignId, name: s.name, summary: s.summary, importance: s.importance, clues: s.clues });
          setNote(`Added “${s.name}” with ${r.clues} clue${r.clues === 1 ? "" : "s"}.`);
          setAdded({ id: r.id, name: s.name });
        } catch {
          setNote("Couldn't add that. Try again.");
        }
      });
    },
  });
  return (
    <div className="flex basis-full flex-col gap-2" data-testid="secret-ai">
      <div className="flex flex-wrap items-center gap-2">
        {ai.wide}
        <label className="inline-flex items-center gap-2 text-sm text-muted">
          How much it matters
          <select
            value={String(level)}
            onChange={(e) => setLevel(e.target.value === "mix" ? "mix" : (Number(e.target.value) as Importance))}
            className="min-h-11 rounded-md border border-border bg-surface px-2 text-base text-text sm:min-h-9 sm:text-sm"
          >
            {LEVELS.map((l) => (
              <option key={String(l.value)} value={String(l.value)}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {ai.list}
      {(saving || note) && (
        <p role="status" className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm ${added && !saving ? "rounded-md border border-good/40 bg-good/5 px-2.5 py-1" : "text-xs text-muted"}`}>
          <span className={added && !saving ? "text-text" : ""}>{saving ? "Adding…" : added ? `✓ ${note}` : note}</span>
          {!saving && added && (
            <Link
              href={editHref(worldId, added.id, pathname)}
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-xs font-semibold text-accent hover:border-accent"
              aria-label={`Edit ${added.name}`}
            >
              <PencilIcon /> Edit it
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

/** "Suggest a clue" on one secret: clue options that point to it; each one picked is added as its clue. */
export function SecretClueAi({
  worldId,
  campaignId,
  secret,
  clues,
  call,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  secret: { id: string; name: string; summary: string; importance: number };
  clues: string[];
  call?: typeof suggestFields;
  preview?: boolean;
}) {
  const n = Math.min(3, Math.max(1, secret.importance)) as Importance;
  const need = Math.max(0, CLUES_FOR[n] - clues.length);
  return (
    <AiAdd
      worldId={worldId}
      campaignId={campaignId}
      preview={preview}
      {...(call || preview ? { call: call ?? cannedClues() } : {})}
      type="clue"
      label="Clue"
      cta={need ? `Suggest clues with AI (needs ${need} more)` : "Suggest a clue with AI"}
      hint="One clue that points to this secret, written as: what the players find — where or from whom (a place or person already in the campaign, by name). Each option is reachable a different way: one in a place, one from a person, one from something the villain or a faction does. Make it concrete and gameable: something they can pick up, overhear or see. Never repeat a clue already listed."
      context={() => ({
        kind: `Clue for a ${IMPORTANCE[n]} secret (${WEIGHT[n].split(":")[1].trim()}) — it should have ${CLUES_FOR[n]} clue${CLUES_FOR[n] === 1 ? "" : "s"} in all`,
        name: secret.name,
        summary: secret.summary,
        known: (clues.length ? { "Clues already pointing here": clues.join("; ").slice(0, 2000) } : {}) as Record<string, string>,
      })}
      parse={(o) => {
        const { clues: [c] = [] } = parseSecret(`x\nClue: ${o.replace(/^clue\s*[:.]\s*/i, "")}`);
        return { name: c?.name || o.trim().slice(0, 200), fields: { secret: secret.id, where: c?.where ?? "" } };
      }}
    />
  );
}

function cannedClues(): typeof suggestFields {
  return async () => ({ ok: true, options: { clue: ["A salvage token stamped with the Fenmoor crest — on a wrecker's body", "The harbormaster's tide book has torn-out pages — Brinehold harbor office", "Fenmoor's steward buys lamp oil in bulk before every storm — The Gull & Anchor"] } });
}

/** Canned options for dev previews, shaped like the real ones. */
export function cannedSecrets(): typeof suggestFields {
  const sets = [
    [
      "Key: Orrin sank the Gannet himself to pay Fenmoor's debt — It turns Wren's friend into the man who drowned her sister's ship.\nClue: The Gannet's logbook in Orrin's sea chest — The Gull & Anchor, upstairs\nClue: Mara Vey saw Orrin row out the night of the wreck — Brinehold docks\nClue: Fenmoor pays Orrin in salvage tokens — on any wrecker the party catches",
      "Key: The Lamp-Mother's son crews a wrecker boat — It explains the bribe and gives Tamsin leverage over the Keepers.\nClue: A boy's oilskin with her stitching — the Sunken Chapel\nClue: He brags at the tavern on payday — The Gull & Anchor\nClue: His name is in the wreck ledger — Old Brine",
      "Key: Fenmoor plans to wreck the grain ship on Lamp Night — If the party knows, they can save Brinehold from famine.\nClue: A Lamp Night tide chart marked in green — Fenmoor Manor study\nClue: Guards bought extra rope and grapnels — the chandler on the quay\nClue: Aldric tells his steward to empty the granary — overheard at the manor gate",
    ],
  ];
  let i = 0;
  return async (): Promise<FieldSuggestResult> => {
    await new Promise((r) => setTimeout(r, 300));
    return { ok: true, options: { secret: sets[i++ % sets.length] } };
  };
}

"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { editHref } from "@/lib/back-path";
import { PencilIcon, useFieldAi, type OptionView } from "@/features/ai/field-ai";
import type { FieldSuggestInput, suggestFields } from "@/features/ai/field-suggest";
import { aiQuickAdd } from "./actions";

/**
 * "Suggest with AI" that adds story entries (clues, rumors…): three options from the campaign,
 * and each one picked is saved as a new entry. The list stays open so the DM can add several.
 */
export function AiAdd({
  worldId,
  campaignId,
  type,
  label,
  cta,
  hint,
  context,
  parse,
  preview = false,
  view,
  call,
}: {
  worldId: string;
  campaignId: string;
  /** The story type to create, e.g. "clue". */
  type: string;
  /** What one option is, e.g. "Clue". */
  label: string;
  cta: string;
  /** The shape of one option, for the AI. */
  hint: string;
  context: () => Pick<FieldSuggestInput, "kind" | "name" | "summary" | "known">;
  /** One option → the entry's name and fields. */
  parse: (option: string) => { name: string; summary?: string; fields?: Record<string, string> };
  preview?: boolean;
  /** How each option shows in the list (a tag, a shorter line). */
  view?: OptionView;
  /** Stand-in for the server call (dev previews). */
  call?: typeof suggestFields;
}) {
  const pathname = usePathname();
  const [saving, start] = useTransition();
  const [note, setNote] = useState("");
  // The last entry added, so the DM can fix it right away (card #426: editable after, too).
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const ai = useFieldAi({
    label,
    cta,
    keepOpen: true,
    view,
    useLabel: `Add ${label.toLowerCase()}`,
    ...(call ? { call } : {}),
    input: () => ({ worldId, campaignId, ...context(), ask: [{ key: type, label, hint, secret: false, long: false }] }),
    onPick: (o) => {
      const { name, summary, fields } = parse(o);
      setAdded(null);
      if (preview) return setNote(`Preview: would add “${name}”.`);
      setNote("");
      start(async () => {
        try {
          const r = await aiQuickAdd({ worldId, campaignId, type, name, summary, fields });
          setNote(`Added “${name}”.`);
          if (r?.id) setAdded({ id: r.id, name });
        } catch {
          setNote("Couldn't add that. Try again.");
        }
      });
    },
  });
  return (
    <div className="flex basis-full flex-col gap-1">
      {ai.wide}
      {ai.list}
      {(saving || note) && (
        <p role="status" className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm ${added && !saving ? "rounded-md border border-good/40 bg-good/5 px-2.5 py-1" : "text-xs text-muted"}`}>
          <span className={added && !saving ? "text-text" : ""}>{saving ? "Adding…" : added ? `✓ ${note}` : note}</span>
          {!saving && added && (
            // A real button, not a small inline word, so it can't be missed (review #503).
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

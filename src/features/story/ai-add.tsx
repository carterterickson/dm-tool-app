"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useFieldAi, type OptionView } from "@/features/ai/field-ai";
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
        <p role="status" className="text-xs text-muted">
          {saving ? "Adding…" : note}
          {!saving && added && (
            <>
              {" "}
              <Link href={`/w/${worldId}/lore/${added.id}/edit`} className="font-medium text-accent hover:underline" aria-label={`Edit ${added.name}`}>
                Edit
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}

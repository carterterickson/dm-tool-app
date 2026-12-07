"use client";

import { useState, useTransition } from "react";
import { useFieldAi } from "@/features/ai/field-ai";
import type { FieldSuggestInput } from "@/features/ai/field-suggest";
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
  parse: (option: string) => { name: string; fields?: Record<string, string> };
  preview?: boolean;
}) {
  const [saving, start] = useTransition();
  const [note, setNote] = useState("");
  const ai = useFieldAi({
    label,
    cta,
    keepOpen: true,
    input: () => ({ worldId, campaignId, ...context(), ask: [{ key: type, label, hint, secret: false, long: false }] }),
    onPick: (o) => {
      const { name, fields } = parse(o);
      if (preview) return setNote(`Preview: would add “${name}”.`);
      setNote("");
      start(async () => {
        try {
          await aiQuickAdd({ worldId, campaignId, type, name, fields });
          setNote(`Added “${name}”.`);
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
        </p>
      )}
    </div>
  );
}

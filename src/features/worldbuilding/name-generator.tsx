"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { createStub } from "@/features/lore/actions";
import { seeded } from "@/lib/dice";
import { cultureNames, generateNames } from "./names";

type Culture = { id: string; name: string; fields: Record<string, string> };

/** Name generator (T-02.03.02): pick a culture, get 8 names, save one as an NPC or place. */
export function NameGenerator({ worldId, cultures, preview = false }: { worldId: string; cultures: Culture[]; preview?: boolean }) {
  const [cultureId, setCultureId] = useState(cultures[0]?.id ?? "");
  const [kind, setKind] = useState<"person" | "place">("person");
  const [seed, setSeed] = useState(1);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const culture = cultures.find((c) => c.id === cultureId);
  const names = useMemo(
    () => generateNames(cultureNames(culture?.fields ?? {}), kind, 8, seeded(seed * 7919 + (culture?.name.length ?? 0))),
    [culture, kind, seed],
  );
  const samples = cultureNames(culture?.fields ?? {});
  const sampleCount = kind === "place" ? samples.place.length : samples.given.length;

  const save = (name: string) => {
    if (preview) {
      setSaved((s) => ({ ...s, [name]: "preview" }));
      return;
    }
    setError("");
    start(async () => {
      try {
        const e = await createStub({
          worldId,
          name,
          type: kind === "place" ? "location" : "npc",
          fields: culture ? { culture: culture.id } : {},
          tags: culture ? [culture.name.toLowerCase().replace(/\s+/g, "-").slice(0, 60)] : [],
        });
        setSaved((s) => ({ ...s, [name]: e.id }));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't save");
      }
    });
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm font-medium">
          Culture
          <select className={input} value={cultureId} onChange={(e) => setCultureId(e.target.value)}>
            <option value="">No culture (random syllables)</option>
            {cultures.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div role="radiogroup" aria-label="Kind of name" className="flex rounded-md border border-border">
          {(["person", "place"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={`min-h-11 px-3 text-sm sm:min-h-9 ${kind === k ? "bg-accent-soft font-medium" : "text-muted"}`}
            >
              {k === "person" ? "People" : "Places"}
            </button>
          ))}
        </div>
        <button type="button" className={button} onClick={() => setSeed((s) => s + 1)}>
          New names
        </button>
      </div>
      {culture && sampleCount < 3 && (
        <p className="text-sm text-warn">
          {culture.name} has {sampleCount} sample {kind === "place" ? "place" : "given"} names. Add 8 or more for names that sound like them; until then these are random syllables.
        </p>
      )}
      <ul aria-label="Generated names" className="grid gap-2 sm:grid-cols-2">
        {names.map((n) => (
          <li key={n} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-1.5">
            <span className="font-medium">{n}</span>
            {saved[n] ? (
              saved[n] === "preview" ? (
                <span className="text-sm text-good">Saved</span>
              ) : (
                <Link className="text-sm text-accent underline" href={`/w/${worldId}/lore/${saved[n]}/edit`}>
                  Saved · edit
                </Link>
              )
            ) : (
              <button type="button" disabled={pending} onClick={() => save(n)} className={`${buttonQuiet} min-h-9 px-3`}>
                Save as {kind === "place" ? "place" : "NPC"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    </div>
  );
}

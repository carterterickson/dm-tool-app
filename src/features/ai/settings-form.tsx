"use client";

import { useState, useTransition } from "react";
import { button, input } from "@/components/ui/styles";
import { saveAiSettings } from "./actions";
import { AI_FEATURES, type AiFeature } from "./config";

/** Switch AI features on and off, and set a monthly limit under the server's cap. */
export function AiSettingsForm({ off, myLimit, cap }: { off: string[]; myLimit: number | null; cap: number }) {
  const [disabled, setDisabled] = useState(new Set(off));
  const [limit, setLimit] = useState(myLimit ? String(myLimit) : "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const toggle = (k: string) =>
    setDisabled((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const n = limit.trim() ? Number(limit) : null;
    start(async () => {
      const r = await saveAiSettings({ off: [...disabled], limit: n });
      setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error ?? "Couldn't save." });
    });
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-semibold">Features</legend>
        {(Object.keys(AI_FEATURES) as AiFeature[]).map((k) => (
          <label key={k} className="flex min-h-11 items-center gap-3 text-sm sm:min-h-9">
            <input type="checkbox" checked={!disabled.has(k)} onChange={() => toggle(k)} className="size-4 accent-[var(--accent)]" />
            {AI_FEATURES[k]}
          </label>
        ))}
      </fieldset>
      <label className="flex max-w-xs flex-col gap-1 text-sm font-medium">
        Monthly limit in dollars
        <input
          type="number"
          inputMode="decimal"
          min="0.5"
          step="0.5"
          max={cap}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          placeholder={`${cap} (server cap)`}
          className={input}
        />
        <span className="text-xs font-normal text-muted">AI stops for the month at this amount. Warns at 80%.</span>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" className={button} disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        {msg && <span role="status" className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

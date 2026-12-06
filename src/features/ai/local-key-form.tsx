"use client";

import { useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { removeLocalAiKey, saveLocalAiKey } from "./actions";

/** Local app: paste your own Anthropic key. It stays on this computer. */
export function LocalAiKeyForm({ hint }: { hint: string | null }) {
  const [saved, setSaved] = useState(hint);
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await saveLocalAiKey(key);
      if (r.ok) {
        setSaved(r.hint ?? null);
        setKey("");
        setMsg({ ok: true, text: "Key works and is saved. AI is on." });
      } else setMsg({ ok: false, text: r.error ?? "Couldn't save." });
    });
  };
  const remove = () =>
    start(async () => {
      await removeLocalAiKey();
      setSaved(null);
      setMsg({ ok: true, text: "Key removed. AI is off." });
    });

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      {saved && (
        <p className="text-sm" data-testid="ai-key-saved">
          Saved key ending in <span className="font-mono">{saved}</span>
        </p>
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">{saved ? "Replace your Anthropic API key" : "Your Anthropic API key"}</span>
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          className={`${input} font-mono`}
          placeholder="sk-ant-…"
          value={key}
          onChange={(e) => setKey(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className={button} disabled={pending || !key.trim()}>
          {pending ? "Checking…" : "Save key"}
        </button>
        {saved && (
          <button type="button" className={buttonQuiet} onClick={remove} disabled={pending}>
            Remove key
          </button>
        )}
        {msg && (
          <p role="status" className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`}>
            {msg.text}
          </p>
        )}
      </div>
      <p className="text-xs text-muted">
        Make a key at console.anthropic.com (Settings, API keys) and add a few dollars of credit. The key is saved only on this
        computer, in your DM Tool data folder, and is used only to call Anthropic.
      </p>
    </form>
  );
}

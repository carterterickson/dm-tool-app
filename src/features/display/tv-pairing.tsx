"use client";

import { useState, useSyncExternalStore } from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import { readPairCode, showCode } from "./remote";
import { pairedCode, setPairedCode } from "./sender";

const small = buttonQuiet.replace("px-4", "px-3");

const subscribe = (cb: () => void) => {
  window.addEventListener("dm-tool-tv-code", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("dm-tool-tv-code", cb);
    window.removeEventListener("storage", cb);
  };
};

/** Pair a TV on another device (smart TV browser, old laptop, tablet) by the code it shows. */
export function TvPairing() {
  const code = useSyncExternalStore(subscribe, pairedCode, () => null);
  const [draft, setDraft] = useState("");
  const [bad, setBad] = useState(false);

  if (code)
    return (
      <div className="flex items-center justify-between gap-2 text-xs text-muted" aria-label="Paired TV">
        <span>
          Also showing on TV <span className="font-mono font-semibold text-text">{showCode(code)}</span>
        </span>
        <button type="button" className="underline" onClick={() => setPairedCode(null)}>
          Disconnect
        </button>
      </div>
    );

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        const c = readPairCode(draft);
        setBad(!c);
        if (c) {
          setPairedCode(c);
          setDraft("");
        }
      }}
    >
      <label className="text-xs text-muted" htmlFor="tv-pair">
        TV on another device? Open <span className="font-mono">/tv</span> there and type its code.
      </label>
      <div className="flex gap-2">
        <input id="tv-pair" className={`${input} font-mono uppercase`} placeholder="ABC-123" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} aria-invalid={bad} />
        <button type="submit" className={small}>
          Connect
        </button>
      </div>
      {bad && <p className="text-xs text-bad">That code has 6 letters and numbers, like ABC-123.</p>}
    </form>
  );
}

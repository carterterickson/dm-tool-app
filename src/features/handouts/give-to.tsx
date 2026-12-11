"use client";

import { useEffect, useState } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import type { Given } from "./actions";

const small = buttonQuiet.replace("px-4", "px-3");

export type ShareApi = {
  campaignId: string;
  campaignName: string;
  people: { user_id: string; display_name: string }[];
  givenTo: (input: { campaignId: string; kind: "letter" | "file"; id: string }) => Promise<Given[]>;
  give: (input: { worldId: string; campaignId: string; kind: "letter" | "file"; id: string; to: string }) => Promise<Given[]>;
  takeBack: (input: { worldId: string; campaignId: string; kind: "letter" | "file"; id: string; revealId: string }) => Promise<Given[]>;
};

/**
 * One "Give to" row for every handout, letter or file (usage test pick A, Dec 10): the party's
 * phones, one player's phone, the TV, or print. Below it, who has it now, with Take back.
 */
export function GiveTo({
  worldId,
  kind,
  id,
  share,
  ensureSaved,
  onTv,
  onPrint,
}: {
  worldId: string;
  kind: "letter" | "file";
  /** The handout or file id; empty for a letter that isn't saved yet. */
  id: string;
  share?: ShareApi;
  /** Saves a letter first and returns its id. */
  ensureSaved?: () => Promise<string>;
  onTv?: () => void;
  onPrint?: () => void;
}) {
  const [given, setGiven] = useState<Given[]>([]);
  const [one, setOne] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    if (!share || !id) return;
    share
      .givenTo({ campaignId: share.campaignId, kind, id })
      .then((g) => live && setGiven(g))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [share, kind, id]);
  const shown = id ? given : [];
  const who = (u: string | null) => (u ? share?.people.find((p) => p.user_id === u)?.display_name || "A player" : "The party");

  async function send(to: string) {
    if (!share) return;
    setBusy(true);
    setNote("");
    try {
      // A letter is saved first, so phones get what's on screen, edits included (Codex, PR #586).
      const target = (ensureSaved ? await ensureSaved() : id) || "";
      if (!target) throw new Error("save first");
      setGiven(await share.give({ worldId, campaignId: share.campaignId, kind, id: target, to }));
      setNote(to === "party" ? "On the party's phones" : `On ${who(to)}'s phone`);
    } catch {
      setNote("Couldn't give it. Try again.");
    }
    setBusy(false);
  }

  return (
    <div role="group" aria-label="Give to" className="flex flex-col gap-2 rounded-md border border-border bg-surface-2/50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Give to</span>
        {share && (
          <>
            <button type="button" className={button} disabled={busy} onClick={() => send("party")}>
              Party phones
            </button>
            {share.people.length > 0 && (
              <span className="flex items-center gap-1">
                <select aria-label="One player" className={`${input} w-40`} value={one} onChange={(e) => setOne(e.target.value)}>
                  <option value="">One player…</option>
                  {share.people.map((p) => (
                    <option key={p.user_id} value={p.user_id}>
                      {p.display_name || "A player"}
                    </option>
                  ))}
                </select>
                <button type="button" className={small} disabled={busy || !one} onClick={() => send(one)}>
                  Give
                </button>
              </span>
            )}
          </>
        )}
        {onTv && (
          <button type="button" className={small} onClick={onTv}>
            TV
          </button>
        )}
        {onPrint && (
          <button type="button" className={small} onClick={onPrint}>
            Print
          </button>
        )}
        <span role="status" className="text-xs text-muted">
          {note}
        </span>
      </div>
      {!share && <p className="text-xs text-muted">Start a campaign to give handouts to players&apos; phones.</p>}
      {share && shown.length > 0 && (
        <ul aria-label="Who has it" className="flex flex-col gap-1 text-sm">
          {shown.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2">
              <span>
                {who(g.userId)} <span className="text-xs text-muted">· {share.campaignName}</span>
              </span>
              <button
                type="button"
                className="text-xs text-accent hover:underline"
                onClick={async () => setGiven(await share.takeBack({ worldId, campaignId: share.campaignId, kind, id, revealId: g.id }).catch(() => given))}
              >
                Take back
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import Link from "next/link";
import { button, input } from "@/components/ui/styles";
import { createSession } from "./actions";

export type SessionRow = { id: string; number: number; title: string; status: string; play_date: string | null };

const badge: Record<string, string> = {
  planned: "bg-surface-2 text-muted",
  prepped: "bg-accent-soft text-text",
  live: "bg-lifeline text-lifeline-text",
  played: "bg-surface-2 text-muted",
};

/** Campaign home: next session pinned, then the list (T-04.01.03). */
export function SessionList({ worldId, campaignId, sessions }: { worldId: string; campaignId: string; sessions: SessionRow[] }) {
  const base = `/w/${worldId}/c/${campaignId}`;
  const next = [...sessions].reverse().find((s) => s.status !== "played");
  return (
    <div className="flex flex-col gap-4">
      {next ? (
        <Link href={`${base}/s/${next.id}`} className="flex flex-col gap-1 rounded-lg border border-accent bg-accent-soft p-4">
          <span className="eyebrow">Next up</span>
          <span className="text-lg font-semibold">
            Session {next.number}
            {next.title && `: ${next.title}`}
          </span>
          <span className="text-sm text-muted">
            {next.status === "live" ? "Live now. Open the Run screen." : next.status === "prepped" ? "Prepped. Ready to run." : "Open prep"}
            {next.play_date && ` · ${next.play_date}`}
          </span>
        </Link>
      ) : (
        <form action={createSession} className="flex flex-col gap-3 rounded-lg border border-dashed border-border bg-surface p-4">
          {sessions.length === 0 && (
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="hatch grid size-10 shrink-0 place-items-center rounded-md border border-border font-mono text-sm font-semibold text-accent">1</span>
              <div className="flex flex-col">
                <p className="font-semibold">Plan your first session</p>
                <p className="text-sm text-muted">Give it a title if you like. Prep opens with a strong start, scenes, secrets and monsters to fill in.</p>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
          <input type="hidden" name="campaignId" value={campaignId} />
          <label htmlFor="session-title" className="sr-only">
            Session title
          </label>
          <input id="session-title" name="title" maxLength={200} placeholder="Title (optional)" className={input} />
          <button className={`${button} shrink-0`}>Plan session {(sessions[0]?.number ?? 0) + 1}</button>
          </div>
        </form>
      )}
      <ul className="flex flex-col gap-1">
        {sessions.map((s) => (
          <li key={s.id}>
            <Link href={`${base}/s/${s.id}`} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-2">
              <span className="w-8 font-mono text-sm text-muted tabular-nums">{s.number}</span>
              <span className="flex-1 truncate">{s.title || <span className="text-muted">Untitled</span>}</span>
              {s.play_date && <span className="hidden text-sm text-muted sm:inline">{s.play_date}</span>}
              <span className={`rounded-full px-2 py-0.5 text-xs ${badge[s.status]}`}>{s.status}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

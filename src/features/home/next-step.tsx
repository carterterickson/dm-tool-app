"use client";
import { DEFAULT_SECTIONS } from "@/features/sessions/prep";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { createSession, setSessionStatus } from "@/features/sessions/actions";
import { daysBetween, friendlyDate, homeMode, inDays, type ModeSession } from "./plan";
import { nextStartStep, type StartStep } from "@/features/start/start";

const noop = () => () => {};
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export type PrepProgress = { done: number; total: number; step: { number: number; title: string } | null };

/**
 * The one clear next step at the top of Home (choice 13, A). The mode comes from the DM's own
 * date, so the server renders prep mode and the browser switches to game day or debrief.
 */
export function NextStep({ base, campaignId, sessions, prep, start: path }: { base: string; campaignId: string; sessions: ModeSession[]; prep: PrepProgress | null; /** Start steps while there is no session yet (choice 1 A). */ start?: StartStep[] | null }) {
  const today = useSyncExternalStore(noop, localToday, () => null);
  const mode = homeMode(sessions, today);
  const latest = Math.max(0, ...sessions.map((s) => s.number));
  const title = (s: ModeSession) => `Session ${s.number}${s.title ? ` · ${s.title}` : ""}`;

  const start = (s: ModeSession, label: string, cls = button) => (
    // Starts the session (live, start time set) and opens Run, like Start session on the prep page.
    <form action={setSessionStatus}>
      <input type="hidden" name="id" value={s.id} />
      <input type="hidden" name="status" value="live" />
      <button className={cls}>{label}</button>
    </form>
  );

  let eyebrow: string;
  let head: string;
  let why: string | null = null;
  let actions: React.ReactNode;
  let showBar = false;

  switch (mode.kind) {
    case "live":
      eyebrow = "Live now";
      head = title(mode.session);
      why = "Your session is running.";
      actions = (
        <Link href={`${base}/s/${mode.session.id}/run`} className={button}>
          Open Run →
        </Link>
      );
      break;
    case "game-day":
      eyebrow = "Game day";
      head = `${title(mode.session)} is today`;
      why = "Look over your prep once, then start when the table is ready.";
      showBar = true;
      actions = (
        <>
          {start(mode.session, `Start session ${mode.session.number} →`)}
          <Link href={`${base}/s/${mode.session.id}`} className={buttonQuiet}>
            Final look at prep
          </Link>
        </>
      );
      break;
    case "day-after":
      eyebrow = "Right after the game";
      head = `${title(mode.session)} was ${mode.session.play_date && today && daysBetween(mode.session.play_date, today) === 0 ? "today" : "yesterday"}`;
      why = "Cool down while it's fresh: stars and wishes, recap, world updates.";
      actions = (
        <>
          <Link href={`${base}/s/${mode.session.id}/after`} className={button}>
            After session {mode.session.number} →
          </Link>
          {mode.next && (
            <Link href={`${base}/s/${mode.next.id}`} className={buttonQuiet}>
              Start prep for session {mode.next.number}
            </Link>
          )}
        </>
      );
      break;
    case "prep": {
      const s = mode.session!;
      eyebrow = "Prep week";
      head = title(s);
      why = s.play_date
        ? `${friendlyDate(s.play_date)}${mode.daysAway !== null ? ` (${inDays(mode.daysAway)})` : ""}.`
        : `No date set yet.${mode.usual ? ` You usually play ${mode.usual}s.` : ""}`;
      showBar = true;
      const all = prep && prep.total > 0 && prep.done >= prep.total;
      actions = (
        <>
          <Link href={`${base}/s/${s.id}`} className={`${button} py-1.5 text-left whitespace-normal!`}>
            {all ? "Prep is ready: review it →" : prep?.step ? `${prep.done ? "Continue" : "Start"} prep: step ${prep.step.number}, ${prep.step.title} →` : "Open prep →"}
          </Link>
          {start(s, "Run session", buttonQuiet)}
        </>
      );
      break;
    }
    case "plan": {
      // A brand-new campaign follows its start path: one guided next step, not a second way in.
      const counted = (path ?? []).filter((x) => x.key !== "run");
      const step = sessions.length === 0 && path ? nextStartStep(path) : null;
      if (step) {
        const later = counted.filter((x) => !x.done && x.key !== step.key);
        return (
          <section aria-label="Next up" className="flex flex-col gap-3 rounded-xl border border-accent/25 bg-accent-soft p-5">
            <p className="eyebrow">
              Next up · {counted.filter((x) => x.done).length} of {counted.length} done
            </p>
            <p className="text-xl font-semibold">{step.title}</p>
            {later.length > 0 && <p className="text-sm text-muted">Then: {later.map((x) => x.title.replace(" (optional)", "")).join(", ")}.</p>}
            <Link href={`${base}/start`} className={`${button} self-start`}>
              {step.title.replace(" (optional)", "")} →
            </Link>
          </section>
        );
      }
      return (
        <form action={createSession} aria-label="Plan the next session" className="flex flex-col gap-3 rounded-xl border border-accent/25 bg-accent-soft p-5">
          <p className="eyebrow">Next up</p>
          <p className="text-xl font-semibold">{sessions.length === 0 ? "Plan your first session" : "Plan the next session"}</p>
          <p className="text-sm text-muted">
            Prep opens with {DEFAULT_SECTIONS.length} short steps: look back, the PCs, the world turn, a strong start and more.{mode.usual ? ` You usually play ${mode.usual}s.` : ""}
          </p>
          <input type="hidden" name="campaignId" value={campaignId} />
          <label htmlFor="session-title" className="sr-only">
            Session title
          </label>
          <input id="session-title" name="title" maxLength={200} placeholder="Title (optional)" className={`${input} max-w-md`} />
          <button className={`${button} self-start`}>Plan session {latest + 1} →</button>
        </form>
      );
    }
  }

  return (
    <section aria-label="Next step" className="flex flex-col gap-3 rounded-xl border border-accent/25 bg-accent-soft p-5">
      <div className="flex flex-col gap-1">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="text-2xl leading-snug font-semibold tracking-tight">{head}</h2>
        {why && <p className="text-sm text-muted">{why}</p>}
      </div>
      {showBar && prep && prep.total > 0 && (
        <div className="flex max-w-md flex-col gap-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface" role="progressbar" aria-label="Prep done" aria-valuemin={0} aria-valuemax={prep.total} aria-valuenow={prep.done}>
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((prep.done / prep.total) * 100)}%` }} />
          </div>
          <p className="text-xs text-muted">
            {prep.done} of {prep.total} prep steps ready
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">{actions}</div>
    </section>
  );
}

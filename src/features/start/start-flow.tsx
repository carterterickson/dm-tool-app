import Link from "next/link";
import type { ReactNode } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { CopyButton } from "@/features/players/copy-button";
import { PITCH_EXAMPLES } from "@/features/setup/wizard";
import type { suggestFields } from "@/features/ai/field-suggest";
import { NameField, PitchField, type SaveText, StartSituationField, StartTextProvider, TableFields } from "./start-fields";
import { isMeetingTitle, MEETING, PATHS, scheduleLine, startSteps, tableDone, type StartPath } from "./start";

type Actions = {
  setStartPath?: (f: FormData) => Promise<void>;
  saveStartText?: SaveText;
  prepFirstSession?: (f: FormData) => Promise<void>;
  planMeeting?: (f: FormData) => Promise<void>;
  startInvite?: (f: FormData) => Promise<void>;
};

export type StartData = {
  worldId: string;
  campaignId: string;
  campaignName: string;
  /** The name a blank name became ("New Saltmarch campaign"); the name step is done once it's changed. */
  defaultName: string;
  /** What was typed into Start situation, kept on the campaign guide. */
  startSituation: string;
  path: StartPath;
  pitch: string;
  guide: Record<string, string>;
  invites: string[];
  /** Sessions so far, oldest first. */
  sessions: { id: string; number: number; title: string }[];
};

/**
 * Start a campaign, part 2 (Stage 9, Q5/Q28). Just me: pitch, start situation, prep session 1.
 * With my players: invite them, then one meeting in two parts (session −1 and session 0), or two meetings.
 */
export function StartFlow({ data, actions = {}, aiCall }: { data: StartData; actions?: Actions; /** Canned AI for dev previews. */ aiCall?: typeof suggestFields }) {
  const { worldId, campaignId, path } = data;
  const c = `/w/${worldId}/c/${campaignId}`;
  const hidden = (
    <>
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="campaignId" value={campaignId} />
    </>
  );
  const other = PATHS.find((p) => p.key !== path)!;
  const when = scheduleLine(data.guide);
  const meeting = data.sessions.filter((s) => isMeetingTitle(s.title));
  const first = data.sessions.find((s) => !isMeetingTitle(s.title));
  const auto = { worldId, campaignId, save: actions.saveStartText };
  // Titles and done marks come from startSteps, which Home's Next up reads too (choice 1 A).
  const plan = Object.fromEntries(
    startSteps({ path, invites: data.invites.length, pitch: data.pitch, hasFirstSession: !!first, hasMeeting: meeting.length > 0, named: data.campaignName.trim() !== data.defaultName, table: tableDone(data.guide) }).map((x) => [x.key, x]),
  );
  const nameStep = {
    key: "name",
    title: plan.name.title,
    done: plan.name.done,
    body: <NameField {...auto} initial={data.campaignName === data.defaultName ? "" : data.campaignName} placeholder={data.defaultName} />,
  };
  const steps: { key: string; title: string; done: boolean; body: ReactNode }[] = [
    {
      key: "invite",
      title: plan.invite.title,
      done: plan.invite.done,
      body: (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">One link for the whole group. Players join on their phones and see only what you share.</p>
          {data.invites.length > 0 ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <code className="min-w-0 truncate rounded-md border border-border bg-surface-2 px-2 py-1.5 text-sm" data-testid="invite-link">
                {data.invites[0]}
              </code>
              <CopyButton text={data.invites[0]} label="Copy link" />
              <Link href={`${c}/players`} className="text-sm text-accent hover:underline">
                Manage on Players
              </Link>
            </div>
          ) : (
            <form action={actions.startInvite}>
              {hidden}
              <button className={buttonQuiet}>Make an invite link</button>
            </form>
          )}
        </div>
      ),
    },
    ...(path === "solo"
      ? [
          {
            key: "pitch",
            title: plan.pitch.title,
            done: plan.pitch.done,
            body: (
              <PitchField {...auto} initial={data.pitch} placeholder={PITCH_EXAMPLES[0]} examples={PITCH_EXAMPLES.slice(1)} />
            ),
          },
          {
            key: "table",
            title: plan.table.title,
            done: plan.table.done,
            body: <TableFields {...auto} initial={data.guide} />,
          },
          {
            key: "start",
            title: plan.start.title,
            done: plan.start.done,
            body: (
              <form action={actions.prepFirstSession} className="flex flex-col gap-2">
                {hidden}
                <label htmlFor="start-situation" className="text-sm text-muted">
                  Where are the characters when the story opens, and what just went wrong? It becomes session 1&apos;s strong start.
                </label>
                <StartSituationField {...auto} initial={data.startSituation} campaignName={data.campaignName === data.defaultName ? "" : data.campaignName} aiCall={aiCall} />
                <div className="flex flex-wrap items-center gap-3">
                  <button className={button}>{first ? "Add it and open session prep" : "Make session 1 and prep it"}</button>
                  <Link href={`${c}/setup`} className="text-sm text-accent hover:underline">
                    Want more world first? Setup steps: truths, a starting place, threats
                  </Link>
                </div>
              </form>
            ),
          },
          nameStep,
        ]
      : [
          {
            key: "meeting",
            title: plan.meeting.title,
            done: plan.meeting.done,
            body: (
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 lg:grid-cols-2">
                  {[MEETING.before, MEETING.build].map((part) => (
                    <div key={part.title} className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3">
                      <p className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold">{part.title}</span>
                        <span className="text-xs text-muted">{part.short}</span>
                      </p>
                      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                        {part.items.map((i) => (
                          <li key={i}>{i}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                {meeting.length > 0 ? (
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" data-testid="meeting-planned">
                    On your session list:
                    {meeting.map((s) => (
                      <Link key={s.id} href={`${c}/s/${s.id}`} className="font-medium text-accent hover:underline">
                        {s.title}
                      </Link>
                    ))}
                  </p>
                ) : (
                  <form action={actions.planMeeting} className="flex flex-col gap-3">
                    {hidden}
                    <fieldset className="flex flex-col gap-2">
                      <legend className="mb-1 text-sm font-medium">How many meetings?</legend>
                      <div role="radiogroup" aria-label="How many meetings" className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface-2 p-1 sm:w-96">
                        {[
                          ["one", "One, in two parts"],
                          ["two", "Two meetings"],
                        ].map(([v, l], i) => (
                          <label key={v} className="relative grid min-h-11 cursor-pointer place-items-center rounded-md px-3 text-sm font-semibold text-muted has-[:checked]:bg-surface has-[:checked]:text-text has-[:checked]:shadow-sm sm:min-h-9">
                            <input type="radio" name="split" value={v} defaultChecked={i === 0} className="sr-only" />
                            {l}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <button className={`${button} self-start`}>Add to my sessions</button>
                  </form>
                )}
              </div>
            ),
          },
          nameStep,
          {
            key: "run",
            title: "At the table",
            done: false,
            body: (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <p className="eyebrow">{MEETING.before.title}</p>
                  <Link href={`${c}/zero#guide`} className="text-accent hover:underline">
                    Pitch and tone
                  </Link>
                  <Link href={`${c}/zero#safety`} className="text-accent hover:underline">
                    Lines and veils
                  </Link>
                </div>
                <div className="flex flex-col gap-1.5">
                  <p className="eyebrow">{MEETING.build.title}</p>
                  <Link href={`${c}/zero#build`} className="text-accent hover:underline">
                    World pieces
                  </Link>
                  <Link href={`${c}/zero#backstories`} className="text-accent hover:underline">
                    Goals: short, mid and long
                  </Link>
                  <Link href={`${c}/zero#bonds`} className="text-accent hover:underline">
                    Party links
                  </Link>
                  <Link href={`${c}/approvals`} className="text-sm text-muted hover:underline">
                    Pieces players sent from their phones wait in Approvals
                  </Link>
                </div>
              </div>
            ),
          },
        ]),
  ];
  const done = steps.filter((s) => s.done).length;
  return (
    <StartTextProvider initialPitch={data.pitch}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="eyebrow">Starting {PATHS.find((p) => p.key === path)!.label.toLowerCase()}</p>
            <p className="text-sm text-muted" data-testid="start-schedule">
              {when ? `You play ${when}.` : "No play day set yet."} {done} of {steps.filter((s) => s.key !== "run").length} done.
            </p>
          </div>
          <form action={actions.setStartPath}>
            {hidden}
            <input type="hidden" name="path" value={other.key} />
            <button className="text-sm text-accent hover:underline">Switch to {other.label.toLowerCase()}</button>
          </form>
        </div>
        <ol className="flex flex-col gap-4">
          {steps.map((s, i) => (
            <li key={s.key} className="flex gap-3" aria-labelledby={`start-${s.key}`}>
              <span
                aria-hidden
                className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border text-sm font-semibold ${s.done ? "border-good bg-good text-surface" : "border-border bg-surface text-muted"}`}
              >
                {s.done ? "✓" : s.key === "run" ? "→" : i + 1}
              </span>
              <section className="flex min-w-0 flex-1 flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                <h2 id={`start-${s.key}`} className="text-lg font-semibold">
                  {s.title}
                  {s.done && <span className="sr-only"> (done)</span>}
                </h2>
                {s.body}
              </section>
            </li>
          ))}
        </ol>
      </div>
    </StartTextProvider>
  );
}

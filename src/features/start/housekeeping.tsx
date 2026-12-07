"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { button, input, label, select } from "@/components/ui/styles";
import { CADENCES, DAYS, defaultCampaignName, PATHS, type StartPath } from "./start";

type Option = { id: string; name: string };

/**
 * Start a campaign, part 1: the housekeeping (name, world, system, when you play), then who builds
 * it with you. One screen, every answer optional but the path; the next screen walks that path.
 */
export function Housekeeping({
  worldId,
  worlds,
  systems,
  systemOf,
  action,
}: {
  worldId: string;
  worlds: Option[];
  systems: Option[];
  /** Each world's current system by world id, preselected for the world picked. */
  systemOf: Record<string, string>;
  action?: (form: FormData) => Promise<void>;
}) {
  const [world, setWorld] = useState(worldId);
  const [path, setPath] = useState<StartPath>("table");
  const [newWorld, setNewWorld] = useState("");
  const worldName = world === "new" ? newWorld : (worlds.find((w) => w.id === world)?.name ?? "");
  // A new world starts from this world's system; an existing world shows its own.
  const system = systemOf[world] ?? systemOf[worldId] ?? systems[0]?.id ?? "";
  return (
    <form action={action} onSubmit={action ? undefined : (e) => e.preventDefault()} className="flex flex-col gap-6">
      <input type="hidden" name="worldId" value={worldId} />
      <fieldset className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <legend className="eyebrow px-1">The basics</legend>
        <label className={label}>
          <span>
            Campaign name <span className="font-normal text-muted">(optional)</span>
          </span>
          <input name="name" maxLength={120} placeholder={defaultCampaignName(worldName)} className={input} />
          <span className="text-xs font-normal text-muted">Skip it for now and name it later, with your players if you like.</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            World
            <select name="world" value={world} onChange={(e) => setWorld(e.target.value)} className={select}>
              {worlds.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
              <option value="new">A new world…</option>
            </select>
          </label>
          {world === "new" ? (
            <label className={label}>
              New world&apos;s name
              <input name="newWorld" maxLength={120} placeholder="The Drowned Coast" value={newWorld} onChange={(e) => setNewWorld(e.target.value)} className={input} />
            </label>
          ) : (
            <label className={label}>
              Game system
              <select key={world} name="system" defaultValue={system} className={select}>
                {systems.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <span className="text-xs font-normal text-muted">Set for the whole world.</span>
            </label>
          )}
        </div>
        {world === "new" && (
          <label className={label}>
            Game system
            <select key={world} name="system" defaultValue={system} className={select}>
              {systems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <legend className="eyebrow px-1">When you play</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>
            Day
            <select name="play_day" defaultValue="" className={select}>
              <option value="">Not set</option>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Start time
            <input name="play_time" type="time" className={input} />
          </label>
          <label className={label}>
            How often
            <select name="cadence" defaultValue="" className={select}>
              <option value="">Not set</option>
              {CADENCES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-muted">Your players see this in the campaign guide. You&apos;ll make invite links on the next screen.</p>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-semibold">Who builds it with you?</legend>
        <div role="radiogroup" aria-label="Who builds it with you" className="grid gap-3 sm:grid-cols-2">
          {PATHS.map((p) => (
            <label
              key={p.key}
              className={`flex cursor-pointer flex-col gap-1 rounded-xl border-2 p-4 transition-colors ${path === p.key ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2"}`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <input type="radio" name="path" value={p.key} checked={path === p.key} onChange={() => setPath(p.key)} className="size-4 accent-[var(--color-accent)]" />
                {p.label}
              </span>
              <span className="text-sm text-muted">{p.hint}</span>
              <span className="text-sm">{p.key === "solo" ? "Next: pitch, start situation, prep session 1." : "Next: invite them, then plan one meeting in two parts."}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Submit />
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} aria-busy={pending} className={`${button} self-stretch sm:self-start`}>
      {pending ? "Starting your campaign…" : "Start the campaign"}
    </button>
  );
}

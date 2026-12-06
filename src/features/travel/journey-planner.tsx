"use client";

import { useMemo, useState, useTransition } from "react";
import { button, buttonQuiet, input, select } from "@/components/ui/styles";
import { createStub } from "@/features/lore/actions";
import { setField } from "@/features/story/actions";
import { BUILT_IN_TABLES } from "@/features/tables/builtins";
import { findTable, plainResult, rollOn, type RandomTable } from "@/features/tables/random";
import { advance, formatDate, parseDate, readCalendar } from "@/features/worldbuilding/calendar";
import { AdvanceAndPrompt } from "./advance-prompt";
import { CHECKS, MODES, PACES, TERRAINS, journeyDays, journeyLog, milesPerDay, parseChance, planJourney, type Day } from "./travel";

type Row = { id: string; name: string; status: string; fields: Record<string, string> };
type Place = { id: string; name: string };

const KEYS = ["miles", "mode", "mpd", "pace", "terrain", "checks", "chance", "region", "from", "to"] as const;
type Form = Record<(typeof KEYS)[number], string>;
const BLANK: Form = { miles: "60", mode: "foot", mpd: "", pace: "normal", terrain: "easy", checks: "1/day", chance: "1 in 6", region: "", from: "", to: "" };

/** Plan a journey: days, pace, encounter checks and weather, then move the calendar (T-04.08.01, T-04.08.03). */
export function JourneyPlanner({
  worldId,
  campaignId,
  journeys,
  places,
  regions,
  tables,
  calendar,
  worldTurnHref,
  preview = false,
}: {
  worldId: string;
  campaignId?: string;
  journeys: Row[];
  places: Place[];
  regions: Place[];
  tables: RandomTable[];
  calendar?: { id: string; fields: Record<string, string> };
  worldTurnHref?: string;
  preview?: boolean;
}) {
  const all = useMemo(() => [...tables, ...BUILT_IN_TABLES], [tables]);
  const tableNames = useMemo(() => [...new Set(all.filter((t) => !t.helper).map((t) => t.name))].sort(), [all]);
  const defaultEncounters = tableNames.find((n) => /encounter/i.test(n)) ?? "Complications";
  const [pick, setPick] = useState("");
  const [f, setF] = useState<Form>(BLANK);
  const [weatherTable, setWeatherTable] = useState("Weather");
  const [encounterTable, setEncounterTable] = useState(defaultEncounters);
  const [days, setDays] = useState<Day[] | null>(null);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const input0 = { miles: Number(f.miles) || 0, mode: f.mode, pace: f.pace, terrain: f.terrain, customMpd: Number(f.mpd) || 0, checks: f.checks, chance: f.chance };
  const mpd = milesPerDay(input0);
  const total = journeyDays(input0);
  const pace = PACES.find((p) => p.key === f.pace);
  const chance = parseChance(f.chance);
  const name = (id: string) => places.find((p) => p.id === id)?.name;

  const choose = (id: string) => {
    setPick(id);
    setDays(null);
    setSaved("");
    const j = journeys.find((x) => x.id === id);
    setF(j ? (Object.fromEntries(KEYS.map((k) => [k, j.fields[k] || BLANK[k]])) as Form) : BLANK);
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => {
    setF((cur) => ({ ...cur, [k]: e.target.value }));
    setDays(null);
  };

  const dateOf = useMemo(() => {
    if (!calendar) return undefined;
    const cal = readCalendar(calendar.fields);
    const today = parseDate(cal, calendar.fields.today);
    if (!today) return undefined;
    return (i: number) => formatDate(cal, advance(cal, today, { amount: i, unit: "days" }));
  }, [calendar]);

  const rollTrip = () => {
    const scope = f.region || undefined;
    const from = (n: string) => {
      const t = findTable(n, all, scope);
      return t ? () => plainResult(rollOn(t, all, Math.random, scope).text) : undefined;
    };
    setSaved("");
    setDays(planJourney(input0, Math.random, { weather: from(weatherTable), encounter: from(encounterTable), dateOf }));
  };

  const save = () => {
    if (!days) return;
    const log = journeyLog(days);
    setError("");
    if (preview) {
      setSaved("Saved (preview).");
      return;
    }
    start(async () => {
      try {
        if (pick) {
          const form = new FormData();
          form.set("id", pick);
          form.set("key", "log");
          form.set("value", log);
          await setField(form);
        } else {
          const title = f.from && f.to ? `${name(f.from)} to ${name(f.to)}` : `Journey of ${days.length} days`;
          const fields: Record<string, string> = { log };
          for (const k of KEYS) if (f[k]) fields[k] = f[k];
          const e = await createStub({ worldId, campaignId, type: "journey", name: title, fields });
          setPick(e.id);
        }
        setSaved("Saved to the journey’s trip log.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save it");
      }
    });
  };

  const encounters = days?.reduce((n, d) => n + d.checks.filter((c) => c.hit).length, 0) ?? 0;

  return (
    <div className="flex flex-col gap-4">
      {journeys.length > 0 && (
        <label className="flex max-w-sm flex-col gap-1 text-sm font-medium">
          Journey
          <select className={select} value={pick} onChange={(e) => choose(e.target.value)}>
            <option value="">A new journey</option>
            {journeys.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
                {j.status ? ` (${j.status})` : ""}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          From
          <select className={select} value={f.from} onChange={set("from")}>
            <option value="">Anywhere</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          To
          <select className={select} value={f.to} onChange={set("to")}>
            <option value="">Anywhere</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Miles
          <input className={input} type="number" min={0} inputMode="numeric" value={f.miles} onChange={set("miles")} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Travel by
          <select className={select} value={f.mode} onChange={set("mode")}>
            {MODES.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
                {m.mpd ? ` (${m.mpd} mi/day)` : ""}
              </option>
            ))}
          </select>
        </label>
        {f.mode === "custom" && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            Miles per day
            <input className={input} type="number" min={0} value={f.mpd} onChange={set("mpd")} />
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm font-medium">
          Pace
          <select className={select} value={f.pace} onChange={set("pace")} disabled={f.mode === "ship"}>
            {PACES.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Terrain
          <select className={select} value={f.terrain} onChange={set("terrain")} disabled={f.mode === "ship"}>
            {TERRAINS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Encounter checks
          <select className={select} value={f.checks} onChange={set("checks")}>
            {CHECKS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Chance
          <input className={input} value={f.chance} onChange={set("chance")} placeholder="1 in 6, or 18+ on d20" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Through
          <select className={select} value={f.region} onChange={set("region")}>
            <option value="">The whole world</option>
            {regions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Weather table
          <select className={select} value={weatherTable} onChange={(e) => setWeatherTable(e.target.value)}>
            {tableNames.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Encounter table
          <select className={select} value={encounterTable} onChange={(e) => setEncounterTable(e.target.value)}>
            {tableNames.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-4">
        <p className="flex-1">
          <span className="text-2xl font-semibold" data-testid="journey-days">
            {total} {total === 1 ? "day" : "days"}
          </span>{" "}
          <span className="text-sm text-muted">
            at {mpd} mi a day · checks {chance.label}
            {pace?.note && f.mode !== "ship" ? ` · ${pace.note}` : ""}
          </span>
        </p>
        <button type="button" className={button} disabled={!total} onClick={rollTrip}>
          {days ? "Roll again" : "Roll the trip"}
        </button>
      </div>

      {days && (
        <section className="flex flex-col gap-3" aria-label="Trip">
          <p className="text-sm text-muted">
            {encounters === 0 ? "No encounters. A quiet road." : `${encounters} ${encounters === 1 ? "encounter" : "encounters"} on the way.`}
          </p>
          <ol className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
            {days.map((d) => (
              <li key={d.n} className="flex flex-col gap-1 p-3">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">Day {d.n}</span>
                  {d.date && <span className="text-sm text-muted">{d.date}</span>}
                  <span className="font-mono text-sm text-muted">{d.miles} mi</span>
                </p>
                {d.weather && <p className="text-sm">{d.weather}</p>}
                {d.checks.map((c, i) => (
                  <p key={i} className={`text-sm ${c.hit ? "font-medium text-warn" : "text-muted"}`}>
                    {c.when === "night" ? "Night" : "Day"} check d{c.die} → {c.roll}
                    {c.hit ? `: ${c.encounter}` : ", nothing"}
                  </p>
                ))}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-start gap-3">
            <button type="button" className={`${buttonQuiet} min-h-9 px-3`} disabled={pending} onClick={save}>
              {pick ? "Save to this journey" : "Save as a journey"}
            </button>
            <AdvanceAndPrompt worldId={worldId} calendarId={calendar?.id} days={days.length} label={`Arrive: move the calendar ${days.length} days`} worldTurnHref={worldTurnHref} preview={preview} />
          </div>
          {saved && <p className="text-sm text-good">{saved}</p>}
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
        </section>
      )}
    </div>
  );
}

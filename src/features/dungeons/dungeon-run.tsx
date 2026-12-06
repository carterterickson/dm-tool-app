"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { button, buttonQuiet, card, input, select } from "@/components/ui/styles";
import { useDisplaySender } from "@/features/display/sender";
import { areaRevealed, reduceMap, type FogArea, type MapState } from "@/features/maps/state";
import { MAP_CHANNEL, type DungeonApi, type DungeonRoom, type DungeonSite, type MapChannelMessage } from "./api";
import { bumpClock, guessArea, nextKey, ROOM_STATES, rollWanderer, sortRooms, type RoomState } from "./types";

const small = buttonQuiet.replace("px-4", "px-3");
const selectAuto = select.replace("w-full", "w-auto");

const STATE_LABEL: Record<RoomState, string> = { unexplored: "Unexplored", explored: "Explored", cleared: "Cleared", looted: "Looted" };

/**
 * Running a dungeon room by room (F-04.06): keyed rooms in order, read-aloud text, what's here,
 * traps, treasure and secrets, room state, alarm level and wandering monsters. A room tied to a
 * saved map area reveals its fog with one click (T-04.06.04, T-08.04.02), live on an open map
 * page and the TV.
 */
export function DungeonRun({ api, site, sessionId, loreHref, mapHref }: { api: DungeonApi; site: DungeonSite; sessionId: string | null; loreHref: string; mapHref: string }) {
  const [rooms, setRooms] = useState(site.rooms);
  const [alarm, setAlarmState] = useState(site.fields.alarm || "0/6");
  const [map, setMap] = useState(site.map);
  const [wander, setWander] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const ch = useRef<BroadcastChannel | null>(null);
  const tv = useDisplaySender();

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    ch.current = new BroadcastChannel(MAP_CHANNEL);
    return () => ch.current?.close();
  }, []);

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "Something went wrong");
  const traps = new Map(site.traps.map((t) => [t.id, t]));
  const areaFor = (r: DungeonRoom) => map?.areas.find((a) => a.entityId === r.id);

  async function fog(area: FogArea, op: "reveal" | "hide") {
    if (!map) return;
    setMap({ ...map, state: reduceMap(map.state, { type: "area-fog", id: area.id, op }) });
    ch.current?.postMessage({ type: "area-fog", mapId: map.id, areaId: area.id, op } satisfies MapChannelMessage);
    await api.revealArea({ mapId: map.id, sessionId, areaId: area.id, op }).catch(fail);
  }

  async function setState(r: DungeonRoom, s: RoomState) {
    setRooms((all) => all.map((x) => (x.id === r.id ? { ...x, status: s } : x)));
    await api.setRoomState(r.id, s).catch(fail);
    // Walking in reveals the room on the map.
    const a = areaFor(r);
    if (s !== "unexplored" && a && map && !areaRevealed(map.state.fog, a)) await fog(a, "reveal");
  }

  async function link(r: DungeonRoom, areaId: string) {
    if (!map) return;
    const areas = map.areas.map((a) => (a.id === areaId ? { ...a, entityId: r.id } : a.entityId === r.id ? { ...a, entityId: undefined } : a));
    const state: MapState = { ...map.state, areas };
    setMap({ ...map, areas, state });
    const target = areaId || areaFor(r)?.id;
    if (target) {
      ch.current?.postMessage({ type: "area-link", mapId: map.id, areaId: target, roomId: areaId ? r.id : null } satisfies MapChannelMessage);
      await api.linkArea({ mapId: map.id, areaId: target, roomId: areaId ? r.id : null }).catch(fail);
    }
  }

  const alarmParts = alarm.split("/").map(Number);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-1">
        <Link href={`${loreHref}/${site.id}`} className="text-sm text-muted hover:underline">
          ← {site.name}
        </Link>
        <h1 className="text-2xl font-semibold">Run {site.name}</h1>
        {site.summary && <p className="text-muted">{site.summary}</p>}
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-bad bg-bad/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}

      <section aria-label="Dungeon state" className={`${card} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold">Alarm</span>
          <div className="flex gap-1" role="img" aria-label={`Alarm ${alarm}`}>
            {Array.from({ length: alarmParts[1] || 6 }, (_, i) => (
              <span key={i} className={`size-4 rounded-sm border border-border ${i < alarmParts[0] ? "bg-bad" : "bg-surface-2"}`} />
            ))}
          </div>
          <button type="button" className={small} aria-label="Lower alarm" onClick={() => { const v = bumpClock(alarm, -1); setAlarmState(v); api.setAlarm(site.id, v).catch(fail); }}>
            −
          </button>
          <button type="button" className={small} aria-label="Raise alarm" onClick={() => { const v = bumpClock(alarm, 1); setAlarmState(v); api.setAlarm(site.id, v).catch(fail); }}>
            +
          </button>
          <button
            type="button"
            className={small}
            disabled={!site.fields.wandering}
            onClick={() => {
              const r = rollWanderer(site.fields.wandering ?? "");
              setWander(r ? `Rolled ${r.roll} of ${r.of}: ${r.line}` : null);
            }}
          >
            Roll wandering monster
          </button>
        </div>
        {site.fields.check_every && <p className="text-xs text-muted">Check: {site.fields.check_every}</p>}
        {wander && (
          <p role="status" aria-label="Wandering monster" className="rounded-md bg-surface-2 px-3 py-2 text-sm">
            {wander}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            Battle map
            <select
              className={selectAuto}
              value={map?.id ?? ""}
              onChange={async (e) => {
                const id = e.target.value || null;
                const m = site.maps.find((x) => x.id === id);
                const got = await api.linkMap({ siteId: site.id, mapId: id }).catch((err) => (fail(err), null));
                setMap(m && got ? { id: m.id, name: m.name, ...got } : null);
              }}
            >
              <option value="">No map</option>
              {site.maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          {map && (
            <Link href={`${mapHref}/${map.id}${sessionId ? `?s=${sessionId}` : ""}`} className="text-sm underline">
              Open map
            </Link>
          )}
        </div>
        {map && !map.areas.length && <p className="text-xs text-muted">This map has no saved rooms yet. On the map, use Fog → Room to outline each room once.</p>}
      </section>

      <ol aria-label="Rooms" className="flex flex-col gap-4">
        {rooms.map((r) => {
          const a = areaFor(r);
          const guess = map && !a ? guessArea(r, map.areas.filter((x) => !x.entityId)) : undefined;
          const revealed = !!(a && map && areaRevealed(map.state.fog, a));
          const trap = r.fields.trap ? traps.get(r.fields.trap) : undefined;
          const title = `${r.fields.key ? `${r.fields.key}. ` : ""}${r.name}`;
          return (
            <li key={r.id}>
              <article aria-label={`Room ${title}`} className={`${card} flex flex-col gap-3 ${r.status === "unexplored" ? "" : "border-l-4 border-l-accent pl-[13px]"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="text-lg font-semibold">{title}</h2>
                  <Link href={`${loreHref}/${r.id}/edit`} className="text-sm text-muted hover:underline">
                    Edit
                  </Link>
                </div>
                <div role="group" aria-label="Room state" className="flex flex-wrap gap-1">
                  {ROOM_STATES.map((s) => (
                    <button key={s} type="button" aria-pressed={r.status === s} onClick={() => setState(r, s)} className={`${small} min-h-9 ${r.status === s ? "!border-accent !bg-accent-soft" : ""}`}>
                      {STATE_LABEL[s]}
                    </button>
                  ))}
                </div>
                {r.fields.read_aloud && (
                  <blockquote className="rounded-md border-l-4 border-border bg-surface-2 px-3 py-2 italic">
                    {r.fields.read_aloud}
                    <button type="button" className="ml-2 text-xs not-italic text-muted underline" onClick={() => tv.show({ mode: "title", title: r.name, subtitle: r.fields.read_aloud })}>
                      Show on TV
                    </button>
                  </blockquote>
                )}
                {r.fields.exits && (
                  <p className="text-sm">
                    <span className="font-medium">Exits:</span> {r.fields.exits}
                  </p>
                )}
                {r.fields.here && <Detail label="What's here" text={r.fields.here} />}
                {trap && (
                  <div className="rounded-md border border-bad/50 px-3 py-2 text-sm">
                    <p className="font-medium">
                      Trap: {trap.name} {trap.status && <span className="text-xs text-muted">({trap.status})</span>}
                    </p>
                    {trap.summary && <p>{trap.summary}</p>}
                    {trap.fields.trigger && <p>Trigger: {trap.fields.trigger}</p>}
                    {trap.fields.effect && <p>Effect: {trap.fields.effect}</p>}
                    {trap.fields.disarm && <p>Spot and disarm: {trap.fields.disarm}</p>}
                  </div>
                )}
                {r.fields.treasure && <Detail label="Treasure" text={r.fields.treasure} />}
                {r.fields.secrets && <Detail label="Secrets" text={r.fields.secrets} />}
                {map && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
                    <label className="flex items-center gap-2">
                      Map area
                      <select className={selectAuto} value={a?.id ?? ""} onChange={(e) => link(r, e.target.value)}>
                        <option value="">None</option>
                        {map.areas.map((x) => (
                          <option key={x.id} value={x.id} disabled={!!x.entityId && x.entityId !== r.id}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {guess && (
                      <button type="button" className="text-xs underline" onClick={() => link(r, guess.id)}>
                        Use “{guess.label}”
                      </button>
                    )}
                    {a && (
                      <button type="button" className={small} onClick={() => fog(a, revealed ? "hide" : "reveal")}>
                        {revealed ? "Hide on map" : "Reveal on map"}
                      </button>
                    )}
                    {a && <span className="text-xs text-muted">{revealed ? "Players can see it" : "Under fog"}</span>}
                  </div>
                )}
              </article>
            </li>
          );
        })}
        {!rooms.length && <li className="text-sm text-muted">No rooms yet. Add the first one below.</li>}
      </ol>

      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const name = newName.trim();
          if (!name) return;
          try {
            const r = await api.addRoom({ worldId: site.worldId, siteId: site.id, name, key: nextKey(rooms) });
            setRooms((all) => sortRooms([...all, r]));
            setNewName("");
          } catch (err) {
            fail(err);
          }
        }}
      >
        <input className={input} aria-label="New room name" placeholder={`Room ${nextKey(rooms)} name`} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className={button}>
          Add room
        </button>
      </form>
    </div>
  );
}

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <div className="text-sm">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="whitespace-pre-line">{text}</p>
    </div>
  );
}

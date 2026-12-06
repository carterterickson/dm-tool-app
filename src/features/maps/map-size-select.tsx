"use client";

import { useState } from "react";
import { input } from "@/components/ui/styles";
import { SCALES, mapScale, type MapScale } from "./scale";

const inputAuto = input.replace("w-full", "w-auto");

/**
 * "Where it fits" in a map's side panel: its size, and the bigger map it sits inside.
 * Together they set where the map shows up on the Maps page.
 */
export function MapSizeSelect({
  map,
  value,
  onChange,
  maps,
  onParent,
}: {
  map: { id: string; kind: string; name: string; tags: string[]; parentId: string | null };
  value: string | undefined;
  onChange: (scale: MapScale) => void;
  /** Other maps in the world, for "Sits inside". */
  maps?: { id: string; name: string }[];
  onParent?: (parentId: string | null) => void;
}) {
  const current = mapScale({ ...map, scale: value });
  const [parent, setParent] = useState(map.parentId ?? "");
  return (
    <section aria-label="Where it fits" className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Where it fits</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-xs text-muted">Map size</span>
        <select
          aria-label="Map size"
          className={inputAuto}
          value={current}
          onChange={(e) => onChange(e.target.value as MapScale)}
        >
          {SCALES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {maps && onParent && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted">Sits inside</span>
          <select
            aria-label="Sits inside"
            className={inputAuto}
            value={parent}
            onChange={(e) => {
              setParent(e.target.value);
              onParent(e.target.value || null);
            }}
          >
            <option value="">Nothing (top level)</option>
            {maps
              .filter((m) => m.id !== map.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <p className="text-xs text-muted">
        {value ? "" : "Size is guessed from the name. "}The Maps page starts
        at the biggest map and opens down from there.
      </p>
    </section>
  );
}

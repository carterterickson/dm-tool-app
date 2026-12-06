"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { select } from "@/components/ui/styles";
import { linkMapToPlace } from "@/features/assets/actions";

const selectAuto = select.replace("w-full", "w-auto");

function useLink() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (mapId: string, place: string | null) =>
    start(async () => {
      try {
        await linkMapToPlace({ mapId, placeId: place });
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not link the map");
      }
    });
  return { pending, error, run };
}

export function UnlinkMap({ mapId, name }: { mapId: string; name: string }) {
  const { pending, error, run } = useLink();
  return (
    <button type="button" className="ml-auto text-xs text-muted underline" disabled={pending} aria-label={`Unlink ${name}`} title={error ?? undefined} onClick={() => run(mapId, null)}>
      Unlink
    </button>
  );
}

export function PlaceMapPicker({ placeId, maps }: { placeId: string; maps: { id: string; name: string }[] }) {
  const { pending, error, run } = useLink();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {maps.length > 0 && (
        <select aria-label="Link a map" className={selectAuto} value="" disabled={pending} onChange={(e) => e.target.value && run(e.target.value, placeId)}>
          <option value="">Link a map…</option>
          {maps.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      )}
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </div>
  );
}

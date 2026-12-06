"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { WorldMapWorkspace } from "@/features/maps/world-map";
import { index } from "../../m1/sample";
import { fakeMapsApi } from "../fake-api";
import { sampleMap, sampleWorldMap } from "../sample";

/** ?follow=<placeId> previews the party marker following the campaign's current place. */
export function WorldPreview() {
  const follow = useSearchParams().get("follow");
  const [moved, setMoved] = useState<string | null>(null);
  return (
    <>
      {moved && (
        <p role="status" className="px-4 pt-2 text-sm">
          Current place set to {moved}
        </p>
      )}
      <WorldMapWorkspace
        api={fakeMapsApi}
        map={sampleWorldMap}
        maps={[{ id: sampleMap.id, name: sampleMap.name }]}
        index={index}
        worldHref={(id) => `/dev/m1/entity?id=${id}`}
        mapHref={() => "/dev/m4/map"}
        backHref="/dev/m4"
        partyPlace={follow ? { placeId: follow, campaignName: "The Drowned Crown", onMove: setMoved } : undefined}
      />
    </>
  );
}

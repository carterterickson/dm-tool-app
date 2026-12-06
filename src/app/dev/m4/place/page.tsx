import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaceMapsView } from "@/features/maps/place-maps";
import { PreviewParty } from "./party";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../../m1/sample";
import { sampleMap, sampleWorldMap } from "../sample";

export const metadata: Metadata = { title: pageTitle("Place maps preview") };

const DUSKPORT = "00000000-0000-4000-8000-000000000020";

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold">Duskport</h1>
        <PreviewParty
          placeId={DUSKPORT}
          campaigns={[
            { id: C, name: "The Drowned Crown", placeId: null },
            { id: "00000000-0000-4000-8000-0000000000c9", name: "One-shot: Night market", placeId: DUSKPORT },
          ]}
        />
        <PlaceMapsView
          worldId={W}
          placeId={DUSKPORT}
          maps={[
            { id: sampleWorldMap.id, name: sampleWorldMap.name, kind: "world", location_id: null },
            { id: sampleMap.id, name: "Duskport docks", kind: "battle", location_id: DUSKPORT },
            { id: "00000000-0000-4000-8000-0000000000a3", name: "Drowned Eel taproom", kind: "battle", location_id: DUSKPORT },
          ]}
        />
      </main>
    </ShellFrame>
  );
}

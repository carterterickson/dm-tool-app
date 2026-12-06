import Link from "next/link";
import { requireUser } from "@/features/worlds/data";
import { PlaceMapPicker, UnlinkMap } from "./place-map-picker";

/** Maps of a place (T-08.07.02): maps linked to this location or site, plus a picker to link one. */
export async function PlaceMaps({ worldId, placeId }: { worldId: string; placeId: string }) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("maps").select("id, name, kind, location_id").eq("world_id", worldId).order("name");
  return <PlaceMapsView worldId={worldId} placeId={placeId} maps={data ?? []} />;
}

export function PlaceMapsView({ worldId, placeId, maps }: { worldId: string; placeId: string; maps: { id: string; name: string; kind: string; location_id: string | null }[] }) {
  const linked = maps.filter((m) => m.location_id === placeId);
  return (
    <section aria-label="Maps of this place" className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h2 className="text-sm font-semibold">Maps of this place</h2>
      {linked.length ? (
        <ul className="flex flex-col gap-1">
          {linked.map((m) => (
            <li key={m.id} className="flex items-center gap-2 text-sm">
              <Link href={`/w/${worldId}/maps/${m.id}`} className="underline">
                {m.name}
              </Link>
              <span className="text-xs text-muted">{m.kind === "world" ? "World map" : "Battle map"}</span>
              <UnlinkMap mapId={m.id} name={m.name} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No map linked yet.</p>
      )}
      <PlaceMapPicker placeId={placeId} maps={maps.filter((m) => m.location_id !== placeId).map((m) => ({ id: m.id, name: m.name }))} />
    </section>
  );
}

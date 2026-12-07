import Link from "next/link";
import { buttonQuiet } from "@/components/ui/styles";
import { STATUS_LABEL } from "./catalog";
import { entityModel } from "./data";
import { MODEL_TYPES } from "./groups";
import { ModelCard } from "./model-card";

/** On an entry page (DM): the finished model with Show on TV, or where its request stands, or a Request button. */
export async function EntityModel({ worldId, entityId, type, name }: { worldId: string; entityId: string; type: string; name: string }) {
  if (!MODEL_TYPES.includes(type)) return null;
  const { latest, done } = await entityModel(entityId).catch(() => ({ latest: null, done: null }));
  const open = latest && !["done", "declined"].includes(latest.status) ? latest : null;
  return (
    <div className="flex flex-col gap-2">
      {done && <ModelCard name={name} modelUrl={done.modelUrl!} renderUrl={done.renderUrl} tv />}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {open ? (
          <Link href={`/w/${worldId}/assets/models/${open.id}`} className="text-accent hover:underline">
            3D model: {STATUS_LABEL[open.status].toLowerCase()} →
          </Link>
        ) : (
          <Link href={`/w/${worldId}/assets/models/new?entity=${entityId}`} className={buttonQuiet}>
            {done ? "Request a new 3D model" : "Request a 3D model"}
          </Link>
        )}
      </div>
    </div>
  );
}

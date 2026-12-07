"use client";

import { browserClient } from "@/lib/supabase/browser";
import { saveBuiltMap } from "./actions";
import { readDoc, type BuildDoc } from "./doc";
import { designFile, designPath, readDesignFile, renderForSave, saveInput, savePx } from "./save";

export type BuilderApi = { save: (input: { worldId: string; mapId: string | null; doc: BuildDoc }) => Promise<{ mapId: string }> };

/** Grids of maps whose picture was saved but whose design upload failed (so the stored design is stale). */
const savedLayout = new Map<string, { px: number; shape: BuildDoc["shape"] }>();

/** Browser → Storage (picture, thumbnail), then the server records the map, then the design. */
export const liveBuilderApi: BuilderApi = {
  async save({ worldId, mapId, doc }) {
    const id = mapId ?? crypto.randomUUID();
    const r = await renderForSave(doc);
    const v = Date.now().toString(36);
    const paths = { path: `${worldId}/${id}-${v}.webp`, thumbPath: `${worldId}/${id}-${v}.thumb.webp` };
    const storage = browserClient().storage.from("assets");
    // The grid the current picture was drawn on, so the server can move tokens and fog if it changes.
    // Read before anything is overwritten; a save that got the map through but not the design remembers its own.
    let prevLayout = mapId ? savedLayout.get(id) : undefined;
    if (mapId && !prevLayout) {
      const old = await storage.download(designPath(worldId, id));
      const before = old.data ? readDoc(readDesignFile(await old.data.text())) : null;
      if (before) prevLayout = { px: savePx(before), shape: before.shape };
    }
    for (const [p, b] of [[paths.path, r.blob], [paths.thumbPath, r.thumb]] as const) {
      const up = await storage.upload(p, b, { contentType: "image/webp", upsert: false });
      if (up.error) throw new Error(up.error.message);
    }
    const putDesign = async () => {
      const d = await storage.upload(designPath(worldId, id), designFile(doc), { contentType: "image/svg+xml", upsert: true });
      return d.error;
    };
    // A new map stores its design first (nothing to protect yet, and a retry must not make a second map).
    if (!mapId) {
      const e = await putDesign();
      if (e) throw new Error(e.message);
      return saveBuiltMap(saveInput(doc, worldId, id, true, r, paths));
    }
    // An existing map replaces its design only after the map itself: a failed save keeps the last good design.
    const saved = await saveBuiltMap(saveInput(doc, worldId, id, false, r, paths, prevLayout));
    savedLayout.set(id, { px: r.px, shape: doc.shape });
    const e = await putDesign();
    if (e) throw new Error(`The map was saved, but its editable design wasn't (${e.message}). Press Save again.`);
    savedLayout.delete(id);
    return saved;
  },
};

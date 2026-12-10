"use client";

import { browserClient } from "@/lib/supabase/browser";
import type { MapsApi } from "@/features/maps/api";
import { browseCreatures, mapEncounters } from "@/features/maps/fight-actions";
import { getRule, saveCombat } from "@/features/cockpit/actions";
import { createAsset, createMapFromAsset, deleteAsset, linkAsset, saveMapSettings, saveMapState, unlinkAsset, updateAsset } from "./actions";
import type { AssetRow, AssetsApi } from "./api";
import { convertImage, imageSize } from "./convert";
import { MAX_UPLOAD_BYTES } from "./files";

/** Upload goes browser → Storage directly (server actions cap bodies at 1 MB), then the row is saved. */
export const liveAssetsApi: AssetsApi = {
  async upload({ worldId, file, asMap, onStage }) {
    const id = crypto.randomUUID();
    try {
      onStage?.("converting");
      let blob: Blob = file;
      let thumb: Blob | null = null;
      let width: number | null = null;
      let height: number | null = null;
      let mime = file.type || "application/octet-stream";
      if (mime.startsWith("image/")) {
        const c = await convertImage(file, asMap);
        if (c) {
          ({ blob, thumb, width, height } = c);
          mime = "image/webp";
        } else ({ width, height } = await imageSize(file));
      }
      if (blob.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} is over ${MAX_UPLOAD_BYTES / 1024 ** 2} MB after conversion`);
      onStage?.("uploading");
      const ext = mime === "image/webp" ? "webp" : (file.name.split(".").pop() ?? "bin").toLowerCase().slice(0, 5);
      const path = `${worldId}/${id}.${ext}`;
      const thumbPath = thumb ? `${worldId}/${id}.thumb.webp` : null;
      const storage = browserClient().storage.from("assets");
      const up = await storage.upload(path, blob, { contentType: mime, upsert: false });
      if (up.error) throw new Error(up.error.message);
      if (thumb && thumbPath) await storage.upload(thumbPath, thumb, { contentType: "image/webp", upsert: false });
      onStage?.("saving");
      const row = await createAsset({ id, worldId, filename: file.name, path, thumbPath, mime, bytes: blob.size + (thumb?.size ?? 0), width, height, asMap });
      const signed = await storage.createSignedUrls([path, ...(thumbPath ? [thumbPath] : [])], 3600);
      onStage?.("done");
      const url = signed.data?.[0]?.signedUrl ?? null;
      return {
        id: row.id,
        kind: row.kind,
        name: row.name,
        mime: row.mime,
        bytes: row.bytes,
        width: row.width,
        height: row.height,
        folder: row.folder,
        tags: row.tags,
        license: row.license,
        source: row.source,
        created_at: row.created_at,
        url,
        thumbUrl: signed.data?.[1]?.signedUrl ?? url,
        links: [],
      } satisfies AssetRow;
    } catch (e) {
      onStage?.("error");
      throw e;
    }
  },
  update: (id, patch) => updateAsset(id, patch),
  remove: (id) => deleteAsset(id),
  link: (i) => linkAsset(i),
  unlink: (i) => unlinkAsset(i),
  createMap: (i) => createMapFromAsset(i),
};

export const liveMapsApi: MapsApi = {
  saveState: (i) => saveMapState(i),
  saveMap: (i) => saveMapSettings(i),
  browseCreatures: (i) => browseCreatures(i),
  getCreature: (id) => getRule(id),
  mapEncounters: (id) => mapEncounters(id),
  saveCombat: (i) => saveCombat(i),
};

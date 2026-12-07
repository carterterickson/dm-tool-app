"use client";

import type { AssetsApi } from "@/features/assets/api";
import { AssetLibrary } from "@/features/assets/asset-library";
import { autoTags, kindFromMime, niceName } from "@/features/assets/files";
import { index, W } from "../../m1/sample";
import { sampleAssets } from "../sample";

const failedOnce = new Set<string>();

const fakeApi: AssetsApi = {
  upload: async ({ file, onStage, asMap }) => {
    // "Flaky" files fail their first upload, so the retry path can be tested.
    if (file.name.includes("Flaky") && !failedOnce.has(file.name)) {
      failedOnce.add(file.name);
      throw new Error("Network hiccup");
    }
    onStage?.("converting");
    await new Promise((r) => setTimeout(r, 150));
    onStage?.("uploading");
    await new Promise((r) => setTimeout(r, 150));
    onStage?.("done");
    const url = URL.createObjectURL(file);
    const tags = autoTags(file.name);
    if (asMap && !tags.includes("map")) tags.push("map");
    return { id: crypto.randomUUID(), kind: kindFromMime(file.type), name: niceName(file.name), mime: file.type, bytes: file.size, width: null, height: null, folder: "", tags, license: "", source: "", created_at: new Date().toISOString(), url, thumbUrl: url, links: [] };
  },
  update: async () => {},
  remove: async () => {},
  link: async () => {},
  unlink: async () => {},
  createMap: async () => ({ id: "preview" }),
};

export function AssetsPreview() {
  return <AssetLibrary api={fakeApi} worldId={W} initial={sampleAssets} usage={{ bytes: 182 * 1024 ** 2, files: 4 }} index={index} mapHref={() => "/dev/m4/map"} handoutsHref="/dev/m4/handouts" />;
}

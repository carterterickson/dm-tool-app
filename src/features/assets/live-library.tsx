"use client";

import type { ComponentProps } from "react";
import { AssetLibrary } from "./asset-library";
import { assetFromLink, copyToWorld, paintAsset, setMapGrid } from "./add-actions";
import { liveAssetsApi } from "./live-api";

export function LiveAssetLibrary(props: Omit<ComponentProps<typeof AssetLibrary>, "api" | "mapHref" | "extras" | "copyToWorld"> & { mapBase: string }) {
  const { mapBase, ...rest } = props;
  return (
    <AssetLibrary
      api={liveAssetsApi}
      mapHref={(id) => `${mapBase}/${id}`}
      extras={{ setMapGrid, fromLink: assetFromLink, paint: paintAsset }}
      copyToWorld={(assetId) => copyToWorld({ assetId, worldId: rest.worldId })}
      {...rest}
    />
  );
}

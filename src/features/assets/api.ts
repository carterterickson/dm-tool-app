import type { AssetKind } from "./files";

export type LinkRole = "portrait" | "token" | "map" | "handout" | "ambience" | "other";

export type AssetRow = {
  id: string;
  kind: AssetKind;
  name: string;
  mime: string;
  bytes: number;
  width: number | null;
  height: number | null;
  folder: string;
  tags: string[];
  license: string;
  source: string;
  created_at: string;
  /** Signed URLs (1 hour). */
  url: string | null;
  thumbUrl: string | null;
  links: { entityId: string; name: string; role: LinkRole }[];
  /** Where it's used: linked lore, maps drawn on it, handouts showing it. */
  usedIn?: { label: string; href: string }[];
  /** Library assets from another world: that world's name. */
  world?: string;
};

export type UploadStage = "converting" | "uploading" | "saving" | "done" | "error";

/** What the asset library writes. Server actions + browser Storage in the app; fakes on /dev. */
export type AssetsApi = {
  upload: (input: { worldId: string; file: File; asMap: boolean; onStage?: (s: UploadStage) => void }) => Promise<AssetRow>;
  update: (id: string, patch: Partial<Pick<AssetRow, "name" | "tags" | "folder" | "license" | "source">>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  link: (input: { assetId: string; entityId: string; role: LinkRole }) => Promise<void>;
  unlink: (input: { assetId: string; entityId: string; role: LinkRole }) => Promise<void>;
  createMap: (input: { worldId: string; assetId: string; name: string; kind?: "battle" | "world" }) => Promise<{ id: string }>;
};

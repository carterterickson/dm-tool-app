// 3D model requests (migration 20261207050000_model_requests.sql).
// Kept in its own file and merged into Database in types.ts to keep parallel lanes apart.
import type { Json } from "./types";

export type ModelKind = "character" | "creature" | "building" | "place" | "artifact";
export type ModelStatus = "waiting" | "changes" | "approved" | "building" | "done" | "declined";

type T<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type ModelRequestRow = {
  id: string;
  world_id: string;
  campaign_id: string | null;
  entity_id: string | null;
  name: string;
  kind: ModelKind;
  /** model: a 3D model. picture: a picture made by Rapid Assets. */
  medium: "model" | "picture";
  answers: Json;
  status: ModelStatus;
  dm_note: string;
  build_order: number | null;
  author_id: string | null;
  author_name: string;
  model_asset_id: string | null;
  render_asset_id: string | null;
  decided_at: string | null;
  done_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ModelRequestSecretRow = {
  request_id: string;
  world_id: string;
  hidden: string;
  brief: string;
  updated_at: string;
};

export type GenerationStatus = "sending" | "queued" | "running" | "saving" | "done" | "failed" | "cancelled" | "expired";

/** One try at Tripo (migration 20261208010000_model_generations.sql). DM-only. */
export type ModelGenerationRow = {
  id: string;
  request_id: string;
  world_id: string;
  /** studio/api: Tripo. rapid: Rapid Assets. */
  provider: "studio" | "api" | "rapid";
  preset: "draft" | "good" | "best" | "standard" | "high" | "picture";
  model_version: string;
  /** import: a picture already made on rapidassets.ai, brought in. */
  source: "text" | "image" | "import";
  prompt: string;
  negative: string;
  credits_estimate: number;
  credits_used: number | null;
  task_id: string | null;
  status: GenerationStatus;
  progress: number;
  error: string;
  model_asset_id: string | null;
  render_asset_id: string | null;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  finished_at: string | null;
};

/** The DM's Tripo Studio sign-in. Readable only by its owner; tokens sealed on the server. */
export type TripoConnectionRow = {
  user_id: string;
  client_id: string;
  redirect_uri: string;
  tokens: string;
  expires_at: string | null;
  connected_at: string | null;
  updated_at: string;
};

export type ModelTables = {
  model_requests: T<ModelRequestRow, "world_id" | "name" | "kind">;
  model_request_secrets: T<ModelRequestSecretRow, "request_id">;
  model_generations: T<ModelGenerationRow, "request_id" | "provider" | "preset" | "model_version" | "source" | "prompt" | "credits_estimate">;
  tripo_connections: T<TripoConnectionRow, "client_id" | "redirect_uri">;
  rapid_connections: T<TripoConnectionRow, "client_id" | "redirect_uri">;
};

export type ModelFunctions = {
  player_models: {
    Args: { p_campaign: string };
    Returns: { entity_id: string; name: string; model_path: string; render_path: string | null; done_at: string | null }[];
  };
  /** Portraits of wiki entries this player may see the look of (migration 20261207210000). */
  player_portraits: {
    Args: { p_campaign: string };
    Returns: { entity_id: string; path: string; focus_y?: number | null }[];
  };
};

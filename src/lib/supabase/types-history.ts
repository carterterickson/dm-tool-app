// Activity history and undo (migration 20261202220000_history.sql).
// Kept in its own file and merged into Database in types.ts to keep parallel lanes apart.
import type { Json } from "./types";

export type RevisionRow = {
  id: number;
  world_id: string;
  entity_id: string;
  name: string;
  type: string;
  action: "edit" | "delete";
  entity: Json;
  secret: Json | null;
  links: Json | null;
  campaign_state: Json | null;
  changed_by: string | null;
  created_at: string;
};

export type HistoryTables = {
  entity_revisions: {
    Row: RevisionRow;
    Insert: never;
    Update: never;
    Relationships: [];
  };
};

export type HistoryFunctions = {
  restore_revision: { Args: { p_id: number }; Returns: string };
  /** Migration 20261203010000_patch_session_prep.sql: atomic merge into sessions.prep. */
  patch_session_prep: { Args: { p_id: string; p_set: Json; p_drop?: string[] }; Returns: Json };
};

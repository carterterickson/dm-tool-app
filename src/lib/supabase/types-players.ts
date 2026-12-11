// M5 player portal tables and functions (migration 20261202180000_m5_players.sql).
// Kept in its own file and merged into Database in types.ts to keep parallel lanes apart.
import type { Json } from "./types";

type MemberRole = "owner" | "co_dm" | "player" | "viewer";
export type RevealTier = "hidden" | "name" | "partial" | "full";
export type JournalPrivacy = "private" | "dm" | "party";

/** Builds a Supabase table type from its row; inserts make defaulted columns optional. */
type T<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type PlayerTables = {
  campaign_invites: T<
    {
      id: string;
      campaign_id: string;
      token: string;
      role: MemberRole;
      label: string;
      expires_at: string;
      max_uses: number | null;
      uses: number;
      revoked_at: string | null;
      created_by: string | null;
      created_at: string;
    },
    "campaign_id"
  >;
  pc_players: T<
    { entity_id: string; campaign_id: string; user_id: string; created_at: string },
    "entity_id" | "campaign_id" | "user_id"
  >;
  pc_sheets: T<
    {
      entity_id: string;
      campaign_id: string;
      portrait_url: string;
      ddb_url: string;
      backstory: string;
      stats: Json;
      want: string;
      fear: string;
      voice: string;
      features: string;
      spells: string[];
      updated_at: string;
      updated_by: string | null;
    },
    "entity_id" | "campaign_id"
  >;
  player_settings: T<{ campaign_id: string; sync_stats: boolean; updated_at: string }, "campaign_id">;
  player_journals: T<
    {
      id: string;
      campaign_id: string;
      user_id: string;
      title: string;
      body: string;
      privacy: JournalPrivacy;
      created_at: string;
      updated_at: string;
    },
    "campaign_id"
  >;
  party_notes: T<
    { campaign_id: string; inventory: string; notes: string; updated_at: string; updated_by: string | null },
    "campaign_id"
  >;
  player_nudges: T<
    {
      id: string;
      campaign_id: string;
      user_id: string;
      text: string;
      created_by: string | null;
      created_at: string;
      seen_at: string | null;
    },
    "campaign_id" | "user_id" | "text"
  >;
  handout_reveals: T<
    { id: string; campaign_id: string; asset_id: string; user_id: string | null; caption: string; revealed_at: string },
    "campaign_id" | "asset_id"
  >;
  /** Migration 20261211020000_letter_reveals.sql: written handouts given to phones. */
  letter_reveals: T<{ id: string; campaign_id: string; handout_id: string; user_id: string | null; revealed_at: string }, "campaign_id" | "handout_id">;
  table_live: T<
    { campaign_id: string; scene: Json; initiative: Json; frame: Json; updated_at: string },
    "campaign_id"
  >;
  player_dm_notes: T<
    { campaign_id: string; user_id: string; note: string; updated_at: string },
    "campaign_id" | "user_id"
  >;
};

export type WikiRow = {
  id: string;
  type: string;
  name: string;
  summary: string;
  aliases: string[];
  tags: string[];
  status: string;
  body: Json;
  fields: Json;
  parent_id: string | null;
  campaign_id: string | null;
  tier: Exclude<RevealTier, "hidden">;
  updated_at: string;
  revealed_at: string | null;
};

export type RosterRow = {
  user_id: string;
  display_name: string;
  role: MemberRole;
  pcs: { id: string; name: string }[];
  joined_at: string;
};

export type PlayerFunctions = {
  invite_preview: {
    Args: { p_token: string };
    Returns: { campaign_name: string; world_name: string; valid: boolean }[];
  };
  join_campaign: {
    Args: { p_token: string; p_name?: string };
    Returns: { campaign_id: string; world_id: string }[];
  };
  campaign_roster: { Args: { p_campaign: string }; Returns: RosterRow[] };
  player_wiki: { Args: { p_campaign: string; p_as?: string }; Returns: WikiRow[] };
  player_sessions: {
    Args: { p_campaign: string };
    Returns: { number: number; title: string; play_date: string | null; status: string; recap: string }[];
  };
  player_handouts: {
    Args: { p_campaign: string };
    Returns: {
      asset_id: string;
      name: string;
      kind: string;
      path: string;
      thumb_path: string | null;
      caption: string;
      just_for_me: boolean;
      revealed_at: string;
    }[];
  };
  player_letters: {
    Args: { p_campaign: string };
    Returns: { handout_id: string; title: string; style: string; body: string; image_path: string | null; just_for_me: boolean; revealed_at: string }[];
  };
  mark_nudges_seen: { Args: { p_campaign: string }; Returns: undefined };
  /** Migration 20261210220000_claim_pc.sql (first-time review, choice 7). */
  unclaimed_pcs: { Args: { p_campaign: string; p_as?: string }; Returns: { id: string; name: string; summary: string }[] };
  claim_pc: { Args: { p_campaign: string; p_entity: string }; Returns: undefined };
  set_reveal: { Args: { p_entity: string; p_campaign: string; p_tier: RevealTier }; Returns: undefined };
  /** Migration 20261211010000_pc_page_privacy.sql: a player hides or shows their own PC page. */
  set_my_pc_hidden: { Args: { p_entity: string; p_hidden: boolean }; Returns: string };
};

/** Player world maps (migration 20261202230000_player_maps.sql). */
export type MapTables = {
  map_reveals: T<{ campaign_id: string; map_id: string; revealed_at: string }, "campaign_id" | "map_id">;
};
export type MapFunctions = {
  player_maps: {
    Args: { p_campaign: string };
    Returns: { id: string; name: string; path: string | null; width: number | null; height: number | null; features: Json; revealed_at: string }[];
  };
};

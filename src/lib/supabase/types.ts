// Generated from the Supabase schema (public). Regenerate after each migration.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

import type { MapFunctions, MapTables, PlayerFunctions, PlayerTables } from "./types-players";
import type { HistoryFunctions, HistoryTables } from "./types-history";
import type { ProposalTables } from "./types-proposals";
import type { AiTables } from "./types-ai";
import type { ModelFunctions, ModelTables } from "./types-models";

type MemberRole = "owner" | "co_dm" | "player" | "viewer";
type Visibility = "dm" | "party" | "players" | "public";
export type AppearanceRole = "met" | "mentioned" | "fought" | "revealed" | "visited" | "found" | "advanced";
export type ReviewRating = "knew" | "fuzzy" | "forgot";
export type SessionStatus = "planned" | "prepped" | "live" | "played";
export type SessionEventKind =
  | "note"
  | "reveal"
  | "moment"
  | "roll"
  | "improvised"
  | "combat"
  | "loot"
  | "thread"
  | "clue";
export type CompendiumKind =
  | "creature"
  | "spell"
  | "magic_item"
  | "equipment"
  | "condition"
  | "feat"
  | "background"
  | "species"
  | "rule";
type ContentSourceKind = "srd" | "homebrew" | "private";

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.1" };
  public: {
    Tables: AiTables & PlayerTables & ProposalTables & HistoryTables & MapTables & ModelTables & {
      import_queue: {
        Row: {
          created_at: string;
          id: string;
          image: string | null;
          issues: Json;
          item: Json;
          kind: "creature" | "spell" | "magic_item";
          name: string;
          owner_id: string;
          pdf_page: number | null;
          book_page: number | null;
          reads: Json;
          source_id: string;
          status: "open" | "saved" | "dismissed";
        };
        Insert: {
          created_at?: string;
          id?: string;
          image?: string | null;
          issues?: Json;
          item: Json;
          kind: "creature" | "spell" | "magic_item";
          name: string;
          owner_id?: string;
          pdf_page?: number | null;
          book_page?: number | null;
          reads?: Json;
          source_id: string;
          status?: "open" | "saved" | "dismissed";
        };
        Update: {
          image?: string | null;
          issues?: Json;
          item?: Json;
          name?: string;
          reads?: Json;
          status?: "open" | "saved" | "dismissed";
        };
        Relationships: [];
      };
      book_art: {
        Row: {
          book_page: number | null;
          bytes: number;
          created_at: string;
          entry_id: string | null;
          height: number | null;
          id: string;
          owner_id: string;
          path: string;
          pdf_page: number | null;
          queue_id: string | null;
          source_id: string;
          title: string;
          width: number | null;
        };
        Insert: {
          book_page?: number | null;
          bytes?: number;
          entry_id?: string | null;
          height?: number | null;
          id?: string;
          owner_id?: string;
          path: string;
          pdf_page?: number | null;
          queue_id?: string | null;
          source_id: string;
          title: string;
          width?: number | null;
        };
        Update: {
          entry_id?: string | null;
          queue_id?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      campaign_members: {
        Row: {
          campaign_id: string;
          created_at: string;
          role: MemberRole;
          user_id: string;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          role: MemberRole;
          user_id: string;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          role?: MemberRole;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_members_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      campaigns: {
        Row: {
          archived_at: string | null;
          created_at: string;
          current_place_id: string | null;
          id: string;
          name: string;
          summary: string;
          world_id: string;
        };
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          current_place_id?: string | null;
          id?: string;
          name: string;
          summary?: string;
          world_id: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          current_place_id?: string | null;
          id?: string;
          name?: string;
          summary?: string;
          world_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaigns_world_id_fkey";
            columns: ["world_id"];
            isOneToOne: false;
            referencedRelation: "worlds";
            referencedColumns: ["id"];
          },
        ];
      };
      compendium_entries: {
        Row: {
          body_text: string;
          category: string | null;
          copied_from: string | null;
          cr: number | null;
          created_at: string;
          creature_type: string | null;
          data: Json;
          data_format: string;
          id: string;
          kind: CompendiumKind;
          level: number | null;
          name: string;
          owner_id: string | null;
          rarity: string | null;
          school: string | null;
          search: unknown;
          size: string | null;
          slug: string;
          source_id: string;
          summary: string;
          updated_at: string;
        };
        Insert: {
          body_text?: string;
          category?: string | null;
          copied_from?: string | null;
          cr?: number | null;
          created_at?: string;
          creature_type?: string | null;
          data: Json;
          data_format?: string;
          id?: string;
          kind: CompendiumKind;
          level?: number | null;
          name: string;
          owner_id?: string | null;
          rarity?: string | null;
          school?: string | null;
          search?: never;
          size?: string | null;
          slug: string;
          source_id: string;
          summary?: string;
          updated_at?: string;
        };
        Update: {
          body_text?: string;
          category?: string | null;
          copied_from?: string | null;
          cr?: number | null;
          created_at?: string;
          creature_type?: string | null;
          data?: Json;
          data_format?: string;
          id?: string;
          kind?: CompendiumKind;
          level?: number | null;
          name?: string;
          owner_id?: string | null;
          rarity?: string | null;
          school?: string | null;
          search?: never;
          size?: string | null;
          slug?: string;
          source_id?: string;
          summary?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "compendium_entries_copied_from_fkey";
            columns: ["copied_from"];
            isOneToOne: false;
            referencedRelation: "compendium_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "compendium_entries_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "content_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      content_sources: {
        Row: {
          attribution: string;
          id: string;
          imported_at: string;
          key: string;
          kind: ContentSourceKind;
          license: string;
          owner_id: string | null;
          system: string;
          title: string;
          version: string;
        };
        Insert: {
          attribution?: string;
          id?: string;
          imported_at?: string;
          key: string;
          kind: ContentSourceKind;
          license?: string;
          owner_id?: string | null;
          system?: string;
          title: string;
          version?: string;
        };
        Update: {
          attribution?: string;
          id?: string;
          imported_at?: string;
          key?: string;
          kind?: ContentSourceKind;
          license?: string;
          owner_id?: string | null;
          system?: string;
          title?: string;
          version?: string;
        };
        Relationships: [];
      };
      entities: {
        Row: {
          aliases: string[];
          archived_at: string | null;
          body: NonNullable<Json>;
          campaign_id: string | null;
          created_at: string;
          created_by: string | null;
          fields: NonNullable<Json>;
          id: string;
          name: string;
          parent_id: string | null;
          status: string;
          summary: string;
          tags: string[];
          type: string;
          updated_at: string;
          visibility: Visibility;
          visible_to: string[];
          world_id: string;
        };
        Insert: {
          aliases?: string[];
          archived_at?: string | null;
          body?: NonNullable<Json>;
          campaign_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          fields?: NonNullable<Json>;
          id?: string;
          name: string;
          parent_id?: string | null;
          status?: string;
          summary?: string;
          tags?: string[];
          type: string;
          updated_at?: string;
          visibility?: Visibility;
          visible_to?: string[];
          world_id: string;
        };
        Update: {
          aliases?: string[];
          archived_at?: string | null;
          body?: NonNullable<Json>;
          campaign_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          fields?: NonNullable<Json>;
          id?: string;
          name?: string;
          parent_id?: string | null;
          status?: string;
          summary?: string;
          tags?: string[];
          type?: string;
          updated_at?: string;
          visibility?: Visibility;
          visible_to?: string[];
          world_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "entities_world_id_fkey";
            columns: ["world_id"];
            isOneToOne: false;
            referencedRelation: "worlds";
            referencedColumns: ["id"];
          },
        ];
      };
      entity_campaign_state: {
        Row: {
          campaign_id: string;
          entity_id: string;
          revealed: boolean;
          status: string;
          tier: string;
          revealed_at: string | null;
        };
        Insert: {
          campaign_id: string;
          entity_id: string;
          revealed?: boolean;
          status?: string;
        };
        Update: {
          campaign_id?: string;
          entity_id?: string;
          revealed?: boolean;
          status?: string;
        };
        Relationships: [];
      };
      entity_secrets: {
        Row: {
          body: NonNullable<Json>;
          entity_id: string;
          updated_at: string;
          world_id: string;
        };
        Insert: {
          body?: NonNullable<Json>;
          entity_id: string;
          updated_at?: string;
          world_id: string;
        };
        Update: {
          body?: NonNullable<Json>;
          entity_id?: string;
          updated_at?: string;
          world_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "entity_secrets_entity_id_fkey";
            columns: ["entity_id"];
            isOneToOne: true;
            referencedRelation: "entities";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_options: {
        Row: { id: string; world_id: string; spot: string; text: string; used_at: string | null; created_at: string };
        Insert: { id?: string; world_id: string; spot: string; text: string; used_at?: string | null; created_at?: string };
        Update: { id?: string; world_id?: string; spot?: string; text?: string; used_at?: string | null; created_at?: string };
        Relationships: [];
      };
      duplicate_dismissals: {
        Row: { world_id: string; a_id: string; b_id: string; created_at: string };
        Insert: { world_id: string; a_id: string; b_id: string; created_at?: string };
        Update: { world_id?: string; a_id?: string; b_id?: string; created_at?: string };
        Relationships: [];
      };
      relationships: {
        Row: {
          id: string;
          world_id: string;
          from_id: string;
          to_id: string;
          kind: string;
          label: string;
          reverse_label: string;
          attitude: number;
          note: string;
          dm_only: boolean;
          since: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          world_id: string;
          from_id: string;
          to_id: string;
          kind?: string;
          label?: string;
          reverse_label?: string;
          attitude?: number;
          note?: string;
          dm_only?: boolean;
          since?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          world_id?: string;
          from_id?: string;
          to_id?: string;
          kind?: string;
          label?: string;
          reverse_label?: string;
          attitude?: number;
          note?: string;
          dm_only?: boolean;
          since?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      entity_links: {
        Row: {
          context: string;
          dm_only: boolean;
          source_id: string;
          target_id: string;
          world_id: string;
        };
        Insert: {
          context?: string;
          dm_only?: boolean;
          source_id: string;
          target_id: string;
          world_id: string;
        };
        Update: {
          context?: string;
          dm_only?: boolean;
          source_id?: string;
          target_id?: string;
          world_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "entity_links_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "entities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "entity_links_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "entities";
            referencedColumns: ["id"];
          },
        ];
      };
      sessions: {
        Row: {
          campaign_id: string;
          created_at: string;
          debrief: NonNullable<Json>;
          debriefed_at: string | null;
          recap_shared_at: string | null;
          ended_at: string | null;
          id: string;
          in_world_date: string;
          location_id: string | null;
          number: number;
          play_date: string | null;
          prep: NonNullable<Json>;
          recap: string;
          started_at: string | null;
          status: SessionStatus;
          title: string;
          updated_at: string;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          debrief?: NonNullable<Json>;
          debriefed_at?: string | null;
          recap_shared_at?: string | null;
          ended_at?: string | null;
          id?: string;
          in_world_date?: string;
          location_id?: string | null;
          number: number;
          play_date?: string | null;
          prep?: NonNullable<Json>;
          recap?: string;
          started_at?: string | null;
          status?: SessionStatus;
          title?: string;
          updated_at?: string;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          debrief?: NonNullable<Json>;
          debriefed_at?: string | null;
          recap_shared_at?: string | null;
          ended_at?: string | null;
          id?: string;
          in_world_date?: string;
          location_id?: string | null;
          number?: number;
          play_date?: string | null;
          prep?: NonNullable<Json>;
          recap?: string;
          started_at?: string | null;
          status?: SessionStatus;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      appearances: {
        Row: {
          entity_id: string;
          session_id: string;
          campaign_id: string;
          role: AppearanceRole;
          note: string;
          created_at: string;
        };
        Insert: {
          entity_id: string;
          session_id: string;
          campaign_id: string;
          role: AppearanceRole;
          note?: string;
          created_at?: string;
        };
        Update: {
          entity_id?: string;
          session_id?: string;
          campaign_id?: string;
          role?: AppearanceRole;
          note?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appearances_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appearances_entity_id_fkey";
            columns: ["entity_id"];
            isOneToOne: false;
            referencedRelation: "entities";
            referencedColumns: ["id"];
          },
        ];
      };
      review_cards: {
        Row: {
          entity_id: string;
          card_key: string;
          world_id: string;
          ease: number;
          interval_days: number;
          reps: number;
          lapses: number;
          due_at: string;
          last_rating: ReviewRating | null;
          updated_at: string;
        };
        Insert: {
          entity_id: string;
          card_key: string;
          world_id: string;
          ease?: number;
          interval_days?: number;
          reps?: number;
          lapses?: number;
          due_at?: string;
          last_rating?: ReviewRating | null;
          updated_at?: string;
        };
        Update: {
          entity_id?: string;
          card_key?: string;
          world_id?: string;
          ease?: number;
          interval_days?: number;
          reps?: number;
          lapses?: number;
          due_at?: string;
          last_rating?: ReviewRating | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      session_events: {
        Row: {
          campaign_id: string;
          created_at: string;
          data: NonNullable<Json>;
          entity_id: string | null;
          id: string;
          kind: SessionEventKind;
          session_id: string;
          text: string;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          data?: NonNullable<Json>;
          entity_id?: string | null;
          id?: string;
          kind: SessionEventKind;
          session_id: string;
          text?: string;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          data?: NonNullable<Json>;
          entity_id?: string | null;
          id?: string;
          kind?: SessionEventKind;
          session_id?: string;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_events_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      combats: {
        Row: {
          active: boolean;
          campaign_id: string;
          created_at: string;
          id: string;
          name: string;
          session_id: string;
          state: NonNullable<Json>;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          campaign_id: string;
          created_at?: string;
          id?: string;
          name?: string;
          session_id: string;
          state?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          campaign_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          session_id?: string;
          state?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [];
      };
      // M4 maps and assets (20261202175000_m4_maps_assets.sql)
      assets: {
        Row: {
          id: string;
          world_id: string;
          kind: "image" | "pdf" | "audio" | "other";
          name: string;
          path: string;
          thumb_path: string | null;
          focus_y: number | null;
          mime: string;
          bytes: number;
          width: number | null;
          height: number | null;
          folder: string;
          tags: string[];
          license: string;
          source: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          world_id: string;
          kind: "image" | "pdf" | "audio" | "other";
          name: string;
          path: string;
          thumb_path?: string | null;
          focus_y?: number | null;
          mime: string;
          bytes: number;
          width?: number | null;
          height?: number | null;
          folder?: string;
          tags?: string[];
          license?: string;
          source?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          world_id?: string;
          kind?: "image" | "pdf" | "audio" | "other";
          name?: string;
          path?: string;
          thumb_path?: string | null;
          focus_y?: number | null;
          mime?: string;
          bytes?: number;
          width?: number | null;
          height?: number | null;
          folder?: string;
          tags?: string[];
          license?: string;
          source?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      asset_links: {
        Row: {
          asset_id: string;
          entity_id: string;
          world_id: string;
          role: "portrait" | "token" | "map" | "handout" | "ambience" | "other";
          created_at: string;
        };
        Insert: {
          asset_id: string;
          entity_id: string;
          world_id: string;
          role?: "portrait" | "token" | "map" | "handout" | "ambience" | "other";
          created_at?: string;
        };
        Update: {
          asset_id?: string;
          entity_id?: string;
          world_id?: string;
          role?: "portrait" | "token" | "map" | "handout" | "ambience" | "other";
          created_at?: string;
        };
        Relationships: [];
      };
      maps: {
        Row: {
          id: string;
          world_id: string;
          kind: "battle" | "world";
          name: string;
          asset_id: string | null;
          grid: NonNullable<Json>;
          features: NonNullable<Json>;
          tags: string[];
          notes: string;
          location_id: string | null;
          encounter_id: string | null;
          parent_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          world_id: string;
          kind?: "battle" | "world";
          name: string;
          asset_id?: string | null;
          grid?: NonNullable<Json>;
          features?: NonNullable<Json>;
          tags?: string[];
          notes?: string;
          location_id?: string | null;
          encounter_id?: string | null;
          parent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          world_id?: string;
          kind?: "battle" | "world";
          name?: string;
          asset_id?: string | null;
          grid?: NonNullable<Json>;
          features?: NonNullable<Json>;
          tags?: string[];
          notes?: string;
          location_id?: string | null;
          encounter_id?: string | null;
          parent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      map_states: {
        Row: {
          id: string;
          map_id: string;
          world_id: string;
          session_id: string | null;
          state: NonNullable<Json>;
          updated_at: string;
        };
        Insert: {
          id?: string;
          map_id: string;
          world_id: string;
          session_id?: string | null;
          state?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          id?: string;
          map_id?: string;
          world_id?: string;
          session_id?: string | null;
          state?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [];
      };
      handouts: {
        Row: {
          id: string;
          world_id: string;
          title: string;
          style: "letter" | "wanted" | "newspaper" | "journal" | "image";
          body: string;
          asset_id: string | null;
          clue_id: string | null;
          revealed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          world_id: string;
          title?: string;
          style?: "letter" | "wanted" | "newspaper" | "journal" | "image";
          body?: string;
          asset_id?: string | null;
          clue_id?: string | null;
          revealed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          world_id?: string;
          title?: string;
          style?: "letter" | "wanted" | "newspaper" | "journal" | "image";
          body?: string;
          asset_id?: string | null;
          clue_id?: string | null;
          revealed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          default_world_id: string | null;
          display_name: string;
          id: string;
          theme: string;
        };
        Insert: {
          created_at?: string;
          default_world_id?: string | null;
          display_name?: string;
          id: string;
          theme?: string;
        };
        Update: {
          created_at?: string;
          default_world_id?: string | null;
          display_name?: string;
          id?: string;
          theme?: string;
        };
        Relationships: [];
      };
      worlds: {
        Row: {
          archived_at: string | null;
          created_at: string;
          id: string;
          name: string;
          owner_id: string;
          summary: string;
        };
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          owner_id?: string;
          summary?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          owner_id?: string;
          summary?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: PlayerFunctions & HistoryFunctions & MapFunctions & ModelFunctions & {
      keepalive: { Args: never; Returns: number };
      asset_usage: { Args: never; Returns: { bytes: number; files: number }[] };
      save_entry: {
        Args: { p_source_id: string; p_kind: string; p_item: Json };
        Returns: string;
      };
      set_entity_links: {
        Args: { p_source: string; p_links: Json };
        Returns: undefined;
      };
      save_renown: {
        Args: { p_track: string; p_prev_score: string; p_fields: Json; p_target?: string; p_target_fields?: Json };
        Returns: boolean;
      };
      save_creature: {
        Args: { p_source_id: string; p_item: Json };
        Returns: string;
      };
      search_compendium: {
        Args: { q: string; kinds?: CompendiumKind[]; max_results?: number };
        Returns: {
          id: string;
          kind: CompendiumKind;
          name: string;
          summary: string;
          cr: number | null;
          level: number | null;
          source_key: string;
          rank: number;
        }[];
      };
    };
    Enums: { member_role: MemberRole; visibility: Visibility };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

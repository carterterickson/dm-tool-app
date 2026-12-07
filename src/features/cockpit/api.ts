import type { CombatState } from "@/features/combat/combat";
import type { Prep, StoryRow } from "@/features/sessions/prep";
import type { SearchEntry } from "@/features/lore/search";
import type { CompendiumKind, Json, SessionEventKind } from "@/lib/supabase/types";

/** Prepared encounters for the combat panel (F-04.05). */
export type CockpitEncounters = {
  list: { id: string; name: string; groups: import("@/features/encounters/encounter").FoeGroup[] }[];
  monsters: Record<string, import("@/features/encounters/encounter").MonsterInfo>;
};

export type EventRow = { id: string; kind: string; text: string; entity_id: string | null; created_at: string };
export type RuleHit = { id: string; kind: string; name: string; summary: string; cr: number | null; source_key: string };
export type RuleEntry = { id: string; kind: string; name: string; data: Record<string, unknown>; source: string };

/** Everything the cockpit writes. Real server actions in the app; fakes on the /dev preview. */
export type CockpitApi = {
  savePrep: (sessionId: string, prep: Prep) => Promise<unknown>;
  setPrepMeta: (sessionId: string, meta: import("@/features/sessions/prep").PrepMeta) => Promise<unknown>;
  saveCombat: (input: { sessionId: string; combatId?: string; state: CombatState; active?: boolean }) => Promise<string>;
  logEvent: (input: { sessionId: string; kind: SessionEventKind; text: string; entityId?: string; data?: Json }) => Promise<EventRow>;
  revealSecret: (input: { sessionId: string; secretId: string; to: string; partial?: boolean; pcIds?: string[]; text?: string }) => Promise<EventRow>;
  markClueFound: (input: { sessionId: string; clueId: string }) => Promise<EventRow>;
  touchThread: (input: { sessionId: string; threadId: string; status?: string }) => Promise<EventRow>;
  searchRules: (q: string, kinds?: CompendiumKind[]) => Promise<RuleHit[]>;
  getRule: (id: string) => Promise<RuleEntry | null>;
  /** M2 consequence ledger quick-add (T-03.06.02). Optional so older callers keep working. */
  quickConsequence?: (input: { sessionId: string; text: string }) => Promise<{ consequence: { id: string; name: string }; event: EventRow | null }>;
  setAttitude?: (input: { entityId: string; attitude: string }) => Promise<string>;
  /** Run around blocks (Stage 4). Optional so older callers keep working. */
  blocks?: import("./block-run").BlockApi;
  createStub: (input: { worldId: string; name: string; type: string; campaignId?: string; tags?: string[]; summary?: string; fields?: Record<string, string> }) => Promise<{ id: string; name: string; type: string }>;
};

export type CockpitProps = {
  worldId: string;
  campaignId: string;
  session: { id: string; number: number; title: string; status: string; started_at: string | null; in_world_date?: string };
  prep: Prep;
  index: SearchEntry[];
  story: StoryRow[];
  events: EventRow[];
  combat: { id: string; state: CombatState } | null;
  partyLevel: number;
  /** Prepared encounters to add to initiative (F-04.05). */
  encounters?: CockpitEncounters;
  /** Extra agenda panels rendered on the server, e.g. the M3 story tools (clocks, rumors, hints). */
  storyTools?: import("react").ReactNode;
  /** House rules, random tables and mood sounds from worldbuilding (optional). */
  extras?: import("./extras").CockpitExtras;
  /** Preview pages: rolls never write. */
  preview?: boolean;
  /** Where the party is now (T-08.01.07). */
  currentPlaceId?: string | null;
  /** The campaign's prepared scenes, for the Now card and the Scene pane. */
  scenes?: import("@/features/scenes/scene").SceneRow[];
  /** Tonight's blocks from Prep, taps and reskins (Stage 4). Without blocks Run shows scenes. */
  run?: import("./block-run").RunData;
  /** Which block card layout to use (picks artifact; default "a"). */
  blockLook?: import("./block-run").BlockLook;
};

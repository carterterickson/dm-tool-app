// AI usage, settings and reminders (migration 20261203030000_ai.sql).
// Kept in its own file and merged into Database in types.ts to keep parallel lanes apart.

type T<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type AiUsageRow = {
  id: string;
  user_id: string;
  campaign_id: string | null;
  feature: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  created_at: string;
};

export type AiSettingsRow = {
  user_id: string;
  off: string[];
  monthly_limit_usd: number | null;
  updated_at: string;
};

export type AiReminderSource = { kind: "entity" | "session" | "event"; id: string; label: string };
export type AiReminderStatus = "open" | "dismissed" | "snoozed" | "done";

export type AiReminderRow = {
  id: string;
  campaign_id: string;
  session_id: string | null;
  text: string;
  why: string;
  sources: AiReminderSource[];
  status: AiReminderStatus;
  created_at: string;
  updated_at: string;
};

export type AiTables = {
  ai_usage: T<AiUsageRow, "feature" | "model">;
  ai_settings: T<AiSettingsRow, never>;
  ai_reminders: T<AiReminderRow, "campaign_id" | "text">;
};

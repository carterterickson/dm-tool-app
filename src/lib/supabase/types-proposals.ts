// Approval inbox and lore pitches (migration 20261202210000_proposals.sql).
// Kept in its own file and merged into Database in types.ts to keep parallel lanes apart.

export type ProposalSource = "player" | "transcript" | "ai" | "dm";
export type ProposalKind = "new" | "addition";
export type ProposalStatus = "pending" | "changes" | "approved" | "belief" | "rejected";

type T<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type ProposalRow = {
  id: string;
  campaign_id: string;
  source: ProposalSource;
  author_id: string | null;
  author_name: string;
  kind: ProposalKind;
  target_id: string | null;
  entity_type: string;
  name: string;
  body: string;
  cite: string;
  session_id: string | null;
  confidence: number | null;
  status: ProposalStatus;
  result_id: string | null;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ProposalCommentRow = {
  id: string;
  proposal_id: string;
  campaign_id: string;
  author_id: string | null;
  author_name: string;
  body: string;
  created_at: string;
};

export type ProposalTables = {
  proposals: T<ProposalRow, "campaign_id" | "body">;
  proposal_comments: T<ProposalCommentRow, "proposal_id" | "campaign_id" | "body">;
};

// Carter's review layer: settings read from the server environment.
// Notes and review items live in GitHub issues, so Claude threads can read and act on them.

export type ReviewEnv = {
  GITHUB_REVIEW_TOKEN?: string;
  GITHUB_REVIEW_REPO?: string;
  GITHUB_API_URL?: string;
  REVIEW_ADMINS?: string;
};

export type ReviewConfig = {
  token: string | null;
  repo: string;
  api: string;
  admins: string[];
  /** Branch that holds screenshots. claude/* branches never deploy (vercel.json). */
  shotsBranch: string;
};

export const LABELS = {
  note: "carter-note",
  review: "review",
  approved: "approved",
  changes: "needs-changes",
  /** Waiting on other work (e.g. a PR); kept out of the Waiting list. */
  blocked: "blocked",
  /** Carter can't test it yet (e.g. waiting on another fix); set aside, still open. */
  skipped: "skipped",
  prApproved: "carter-approved",
  prChanges: "carter-changes",
} as const;

export function reviewConfig(env: ReviewEnv): ReviewConfig {
  return {
    token: env.GITHUB_REVIEW_TOKEN?.trim() || null,
    repo: env.GITHUB_REVIEW_REPO?.trim() || "carterterickson/dm-tool",
    api: (env.GITHUB_API_URL?.trim() || "https://api.github.com").replace(/\/$/, ""),
    admins: (env.REVIEW_ADMINS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    shotsBranch: "claude/review-shots",
  };
}

/** Only the emails in REVIEW_ADMINS see the note button and the Review list. */
export function isReviewer(cfg: ReviewConfig, email: string | undefined | null): boolean {
  return Boolean(email && cfg.admins.includes(email.toLowerCase()));
}

export function currentReviewConfig(): ReviewConfig {
  return reviewConfig({
    GITHUB_REVIEW_TOKEN: process.env.GITHUB_REVIEW_TOKEN,
    GITHUB_REVIEW_REPO: process.env.GITHUB_REVIEW_REPO,
    GITHUB_API_URL: process.env.GITHUB_API_URL,
    REVIEW_ADMINS: process.env.REVIEW_ADMINS,
  });
}

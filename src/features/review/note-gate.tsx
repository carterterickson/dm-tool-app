import { getUser } from "@/lib/supabase/server";
import { currentReviewConfig, isReviewer, LABELS } from "./config";
import { github } from "./github";
import { NoteButton } from "./note-button";

/**
 * Shows the note box and Review link to reviewers only (REVIEW_ADMINS). Everyone else,
 * signed out visitors and players included, gets nothing: the check runs on the server.
 */
export async function NoteGate() {
  const cfg = currentReviewConfig();
  if (!cfg.admins.length) return null;
  const user = await getUser();
  if (!isReviewer(cfg, user?.email)) return null;
  let waiting = 0;
  try {
    const open = await github(cfg).listIssues(LABELS.review, "open", 100);
    waiting = open.filter((i) => !i.pull_request && !i.labels.some((l) => [LABELS.changes, LABELS.blocked, LABELS.skipped].includes((typeof l === "string" ? l : l.name) as never))).length;
  } catch {
    waiting = 0;
  }
  return <NoteButton waiting={waiting} />;
}

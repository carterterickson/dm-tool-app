// What the note box and the Review list do on GitHub. Server side; actions.ts checks
// who is asking first. Takes fetch and the clock as arguments so tests can stand in.

import { LABELS, type ReviewConfig } from "./config";
import { blobUrl, decisionComment, type Decision, noteBody, noteTitle, parseNote, parseReview, shotPath, sortReviews, type NoteInput } from "./format";
import { github } from "./github";

export const MAX_SHOT_BYTES = 2_500_000;

export async function fileNote(
  cfg: ReviewConfig,
  input: NoteInput & { shot?: string | null },
  deps: { fetcher?: typeof fetch; now?: Date; rand?: string } = {},
) {
  const gh = github(cfg, deps.fetcher);
  const now = deps.now ?? new Date();
  const rand = deps.rand ?? Math.random().toString(36).slice(2, 10);
  let shot: string | null = null;
  // A failed screenshot upload shouldn't lose the note: file it without the picture.
  const b64 = input.shot?.replace(/^data:image\/\w+;base64,/, "") ?? "";
  if (b64 && b64.length * 0.75 <= MAX_SHOT_BYTES) {
    try {
      await gh.ensureShotsBranch();
      const path = shotPath("note", now, rand);
      await gh.putShot(path, b64, `Screenshot for Carter's note on ${input.url}`);
      shot = path;
    } catch (e) {
      console.error("note screenshot upload failed", e);
    }
  }
  const issue = await gh.createIssue(
    noteTitle(input.text),
    noteBody({ ...input, shot, repo: cfg.repo, branch: cfg.shotsBranch, at: now }),
    [LABELS.note],
  );
  return { number: issue.number, url: issue.html_url, shot };
}

export async function decideReview(
  cfg: ReviewConfig,
  d: { issue: number; decision: Decision; note: string; shots?: string[] },
  deps: { fetcher?: typeof fetch; now?: Date; rand?: () => string } = {},
) {
  const gh = github(cfg, deps.fetcher);
  const raw = await gh.getIssue(d.issue);
  const item = parseReview(raw, cfg.repo);
  // Screenshots Carter attached to his answer go on the shots branch and into the comment.
  const now = deps.now ?? new Date();
  const rand = deps.rand ?? (() => Math.random().toString(36).slice(2, 10));
  const pics: string[] = [];
  for (const [i, shot] of (d.shots ?? []).entries()) {
    const b64 = shot.replace(/^data:image\/\w+;base64,/, "");
    if (!b64 || b64.length * 0.75 > MAX_SHOT_BYTES) continue;
    if (!pics.length) await gh.ensureShotsBranch();
    const path = shotPath("review", now, rand());
    await gh.putShot(path, b64, `Screenshot for Carter's answer on review #${d.issue}`);
    pics.push(`![Screenshot ${i + 1}](${blobUrl(cfg.repo, cfg.shotsBranch, path)})`);
  }
  const note = [d.note.trim(), ...pics].filter(Boolean).join("\n\n");
  d = { ...d, note };
  await gh.comment(d.issue, decisionComment(d.decision, d.note));
  // Skip only sets the card aside: the PR's thread isn't told, and nothing else changes.
  if (d.decision === "skip") {
    await gh.addLabels(d.issue, [LABELS.skipped]);
    return { ...item, state: "skipped" as const };
  }
  if (d.decision === "unskip") {
    await gh.removeLabel(d.issue, LABELS.skipped);
    const rest = raw.labels.filter((l) => (typeof l === "string" ? l : l.name) !== LABELS.skipped);
    return parseReview({ ...raw, labels: rest }, cfg.repo);
  }
  await gh.removeLabel(d.issue, LABELS.skipped);
  if (d.decision === "approve") {
    await gh.removeLabel(d.issue, LABELS.changes);
    await gh.addLabels(d.issue, [LABELS.approved]);
    await gh.close(d.issue);
  } else {
    await gh.addLabels(d.issue, [LABELS.changes]);
  }
  // The PR's own thread watches the PR, so tell it there too.
  if (item.pr) {
    await gh.comment(item.pr, decisionComment(d.decision, d.note, d.issue));
    if (d.decision === "approve") {
      await gh.removeLabel(item.pr, LABELS.prChanges);
      await gh.addLabels(item.pr, [LABELS.prApproved]);
    } else {
      await gh.removeLabel(item.pr, LABELS.prApproved);
      await gh.addLabels(item.pr, [LABELS.prChanges]);
    }
  }
  return { ...item, state: d.decision === "approve" ? ("approved" as const) : ("changes" as const) };
}

export async function loadReview(cfg: ReviewConfig, deps: { fetcher?: typeof fetch } = {}) {
  const gh = github(cfg, deps.fetcher);
  const [open, done, notes] = await Promise.all([
    gh.listIssues(LABELS.review, "open"),
    gh.listIssues(LABELS.review, "closed", 10),
    gh.listIssues(LABELS.note, "all", 20),
  ]);
  const real = (i: { pull_request?: unknown }) => !i.pull_request;
  return {
    items: sortReviews(open.filter(real).map((i) => parseReview(i, cfg.repo))),
    done: done.filter(real).map((i) => parseReview(i, cfg.repo)),
    notes: notes.filter(real).map(parseNote),
  };
}

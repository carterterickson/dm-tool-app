import "server-only";
import { issueBody, issueTitle, type Feedback } from "./format";

// Files one feedback note as an issue in Carter's private feedback repo. Used by /api/feedback
// (notes from copies of the local app) and by signed-in players on the online site.

export type FileResult = "filed" | "off" | "failed";

export async function fileFeedbackIssue(f: Feedback, opts: { from?: string; labels?: string[] } = {}): Promise<FileResult> {
  const token = process.env.FEEDBACK_GITHUB_TOKEN;
  const repo = process.env.FEEDBACK_REPO;
  if (!token || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return "off";
  const api = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const res = await fetch(`${api}/repos/${repo}/issues`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "content-type": "application/json" },
    body: JSON.stringify({ title: issueTitle(f), body: issueBody(f, { from: opts.from }), labels: ["tester-feedback", f.kind, ...(opts.labels ?? [])] }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res?.ok) {
    console.error("feedback: GitHub said", res?.status);
    return "failed";
  }
  return "filed";
}

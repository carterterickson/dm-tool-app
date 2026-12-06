// Minimal GitHub REST client for the review layer. Takes the config so tests can point
// it at a stand-in server. The token stays on the server.

import type { GhIssue } from "./format";
import type { ReviewConfig } from "./config";

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function github(cfg: ReviewConfig, fetcher: typeof fetch = fetch) {
  if (!cfg.token) throw new GitHubError(503, "Notes aren't set up yet: add GITHUB_REVIEW_TOKEN in Vercel.");
  const base = `${cfg.api}/repos/${cfg.repo}`;
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetcher(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new GitHubError(res.status, `GitHub ${method} ${path} failed (${res.status}): ${text.slice(0, 200)}`);
    }
    return (res.status === 204 ? null : await res.json()) as T;
  }

  /** Make the screenshots branch from main the first time it's needed. */
  async function ensureShotsBranch() {
    try {
      await call("GET", `/git/ref/heads/${cfg.shotsBranch}`);
    } catch (e) {
      if (!(e instanceof GitHubError) || e.status !== 404) throw e;
      const main = await call<{ object: { sha: string } }>("GET", `/git/ref/heads/main`);
      await call("POST", `/git/refs`, { ref: `refs/heads/${cfg.shotsBranch}`, sha: main.object.sha });
    }
  }

  return {
    ensureShotsBranch,
    putShot: (path: string, base64: string, message: string) =>
      call("PUT", `/contents/${path}`, { message, content: base64, branch: cfg.shotsBranch }),
    getShot: async (path: string): Promise<{ content: string } | null> => {
      try {
        return await call<{ content: string }>("GET", `/contents/${path}?ref=${encodeURIComponent(cfg.shotsBranch)}`);
      } catch (e) {
        if (e instanceof GitHubError && e.status === 404) return null;
        throw e;
      }
    },
    createIssue: (title: string, body: string, labels: string[]) =>
      call<GhIssue>("POST", `/issues`, { title, body, labels }),
    getIssue: (n: number) => call<GhIssue>("GET", `/issues/${n}`),
    listIssues: (label: string, state: "open" | "closed" | "all", perPage = 50) =>
      call<GhIssue[]>("GET", `/issues?labels=${encodeURIComponent(label)}&state=${state}&per_page=${perPage}&sort=updated&direction=desc`),
    comment: (n: number, body: string) => call("POST", `/issues/${n}/comments`, { body }),
    addLabels: (n: number, labels: string[]) => call("POST", `/issues/${n}/labels`, { labels }),
    removeLabel: async (n: number, label: string) => {
      try {
        await call("DELETE", `/issues/${n}/labels/${encodeURIComponent(label)}`);
      } catch (e) {
        if (!(e instanceof GitHubError) || e.status !== 404) throw e;
      }
    },
    close: (n: number) => call("PATCH", `/issues/${n}`, { state: "closed", state_reason: "completed" }),
  };
}

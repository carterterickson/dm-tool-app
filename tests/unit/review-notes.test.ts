import { describe, expect, it } from "vitest";
import { isReviewer, LABELS, reviewConfig } from "@/features/review/config";
import { noteTitle, pageLabel, parseReview, reviewPages, shotRepoPath, sortReviews, stripFooter, tidyLinks, type GhIssue } from "@/features/review/format";
import { decideReview, fileNote, loadReview } from "@/features/review/service";

const cfg = reviewConfig({ GITHUB_REVIEW_TOKEN: "t0k", REVIEW_ADMINS: "Carter@Example.com, other@x.dev", GITHUB_API_URL: "https://gh.test" });
const REPO = "carterterickson/dm-tool";

type Call = { method: string; path: string; body: Record<string, unknown> | null; auth: string | null };

/** A stand-in GitHub that records every call and answers like the REST API. */
function fakeGitHub(opts: { branchExists?: boolean; issues?: Record<number, GhIssue>; failShot?: boolean } = {}) {
  const calls: Call[] = [];
  const issues = opts.issues ?? {};
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const path = url.replace(`https://gh.test/repos/${REPO}`, "");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method, path, body, auth: new Headers(init.headers).get("authorization") });
    const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status });
    if (path === "/git/ref/heads/claude/review-shots") return opts.branchExists ? json(200, { object: { sha: "s1" } }) : json(404, {});
    if (path === "/git/ref/heads/main") return json(200, { object: { sha: "main-sha" } });
    if (path === "/git/refs") return json(201, {});
    if (path.startsWith("/contents/")) return opts.failShot ? json(500, {}) : json(201, {});
    if (method === "POST" && path === "/issues") return json(201, { number: 101, html_url: `https://github.com/${REPO}/issues/101`, ...body });
    const one = path.match(/^\/issues\/(\d+)$/);
    if (one && method === "GET") return json(200, issues[Number(one[1])]);
    if (path.startsWith("/issues?")) {
      const label = new URL(`https://x${path}`).searchParams.get("labels");
      return json(200, Object.values(issues).filter((i) => i.labels.some((l) => (typeof l === "string" ? l : l.name) === label)));
    }
    return json(200, {});
  }) as typeof fetch;
  return { calls, fetcher };
}

const issue = (n: number, over: Partial<GhIssue> = {}): GhIssue => ({
  number: n,
  title: `[Review] Item ${n}`,
  body: "",
  state: "open",
  html_url: `https://github.com/${REPO}/issues/${n}`,
  updated_at: "2026-12-02T20:00:00Z",
  labels: [{ name: "review" }],
  ...over,
});

describe("note box", () => {
  it("files a note as a carter-note issue with its page and screenshot", async () => {
    const gh = fakeGitHub();
    const r = await fileNote(
      cfg,
      { text: "Add button hides on phone.\nMove it under the title.", url: "https://dm.test/w/abc/lore?x=1", title: "Lore", viewport: "393×852 phone", theme: "dark", shot: "data:image/jpeg;base64,/9j/AAAA" },
      { fetcher: gh.fetcher, now: new Date("2026-12-02T23:00:00Z"), rand: "abc123" },
    );
    expect(r.number).toBe(101);
    // Makes the screenshots branch from main, then commits the picture to it.
    expect(gh.calls.find((c) => c.path === "/git/refs")?.body).toEqual({ ref: "refs/heads/claude/review-shots", sha: "main-sha" });
    const put = gh.calls.find((c) => c.method === "PUT")!;
    expect(put.path).toBe("/contents/shots/2026-12-02/note-abc123.jpg");
    expect(put.body).toMatchObject({ branch: "claude/review-shots", content: "/9j/AAAA" });
    // Then the issue: labelled, titled from the first line, with the page and the picture.
    const created = gh.calls.find((c) => c.method === "POST" && c.path === "/issues")!;
    expect(created.auth).toBe("Bearer t0k");
    expect(created.body?.labels).toEqual([LABELS.note]);
    expect(created.body?.title).toBe("Add button hides on phone.");
    const body = String(created.body?.body);
    expect(body).toContain("Move it under the title.");
    expect(body).toContain("`/w/abc/lore?x=1`");
    expect(body).toContain("393×852 phone · dark");
    expect(body).toContain(`![Screenshot](https://github.com/${REPO}/blob/claude/review-shots/shots/2026-12-02/note-abc123.jpg?raw=true)`);
    expect(body).toContain('<!-- carter-note {"path":"/w/abc/lore?x=1"');
  });

  it("still files the note when the screenshot upload fails", async () => {
    const gh = fakeGitHub({ branchExists: true, failShot: true });
    const r = await fileNote(cfg, { text: "x", url: "https://dm.test/", shot: "data:image/jpeg;base64,AAAA" }, { fetcher: gh.fetcher });
    expect(r.shot).toBeNull();
    expect(String(gh.calls.find((c) => c.path === "/issues")?.body?.body)).not.toContain("![Screenshot]");
  });

  it("refuses without a token", async () => {
    await expect(fileNote(reviewConfig({}), { text: "x", url: "/" })).rejects.toThrow(/GITHUB_REVIEW_TOKEN/);
  });

  it("only REVIEW_ADMINS are reviewers", () => {
    expect(isReviewer(cfg, "carter@example.com")).toBe(true);
    expect(isReviewer(cfg, "player@example.com")).toBe(false);
    expect(isReviewer(cfg, undefined)).toBe(false);
    expect(isReviewer(reviewConfig({}), "carter@example.com")).toBe(false);
  });

  it("titles long notes to fit a list", () => {
    expect(noteTitle("a ".repeat(60)).length).toBeLessThanOrEqual(72);
    expect(noteTitle("   ")).toBe("Note");
  });
});

describe("review list", () => {
  const body = [
    '<!-- review {"kind":"pr","pr":94} -->',
    "**What changed:** map toolbar moved.",
    `![Laptop dark](https://github.com/${REPO}/blob/claude/review-shots/shots/2026-12-02/map-ld.jpg?raw=true)`,
    `![Phone light](https://raw.githubusercontent.com/${REPO}/claude/review-shots/shots/2026-12-02/map-pl.jpg)`,
    "![outside](https://example.com/x.png)",
  ].join("\n");

  it("reads kind, PR and screenshots from the issue", () => {
    const r = parseReview(issue(7, { body }), REPO);
    expect(r).toMatchObject({ kind: "pr", pr: 94, state: "waiting", title: "Item 7" });
    expect(r.shots).toEqual([
      { label: "Laptop dark", path: "shots/2026-12-02/map-ld.jpg", phone: false },
      { label: "Phone light", path: "shots/2026-12-02/map-pl.jpg", phone: true },
    ]);
    expect(r.text).toBe("**What changed:** map toolbar moved.");
  });

  it("never serves files outside the screenshots folder", () => {
    expect(shotRepoPath("shots/../.env", REPO)).toBeNull();
    expect(shotRepoPath("src/app/page.tsx", REPO)).toBeNull();
  });

  it("keeps blocked items out of Waiting", () => {
    expect(parseReview(issue(4, { labels: ["review", "blocked"] }), REPO).state).toBe("blocked");
  });

  it("puts waiting items first, oldest first", () => {
    const a = parseReview(issue(1, { updated_at: "2026-12-02T10:00:00Z", labels: ["review", "needs-changes"] }), REPO);
    const b = parseReview(issue(2, { updated_at: "2026-12-02T12:00:00Z" }), REPO);
    const c = parseReview(issue(3, { updated_at: "2026-12-02T11:00:00Z" }), REPO);
    expect(sortReviews([a, b, c]).map((i) => i.number)).toEqual([3, 2, 1]);
  });

  it("Approve labels, comments and closes the item, and marks its PR approved", async () => {
    const gh = fakeGitHub({ issues: { 7: issue(7, { body }) } });
    await decideReview(cfg, { issue: 7, decision: "approve", note: "Looks right." }, { fetcher: gh.fetcher });
    const seen = gh.calls.map((c) => `${c.method} ${c.path}`);
    expect(seen).toContain("POST /issues/7/comments");
    expect(seen).toContain("PATCH /issues/7");
    expect(gh.calls.find((c) => c.path === "/issues/7/labels")?.body).toEqual({ labels: ["approved"] });
    expect(gh.calls.find((c) => c.path === "/issues/94/labels")?.body).toEqual({ labels: ["carter-approved"] });
    expect(String(gh.calls.find((c) => c.path === "/issues/94/comments")?.body?.body)).toMatch(/Approved.*review #7[\s\S]*Looks right\./);
  });

  it("Needs changes labels the item and the PR and leaves both open", async () => {
    const gh = fakeGitHub({ issues: { 7: issue(7, { body }) } });
    await decideReview(cfg, { issue: 7, decision: "changes", note: "Toolbar overlaps on phone." }, { fetcher: gh.fetcher });
    expect(gh.calls.some((c) => c.method === "PATCH")).toBe(false);
    expect(gh.calls.find((c) => c.path === "/issues/7/labels")?.body).toEqual({ labels: ["needs-changes"] });
    expect(gh.calls.find((c) => c.path === "/issues/94/labels")?.body).toEqual({ labels: ["carter-changes"] });
  });

  it("Skip sets the card aside with its reason and leaves the PR alone", async () => {
    const gh = fakeGitHub({ issues: { 7: issue(7, { body }) } });
    const r = await decideReview(cfg, { issue: 7, decision: "skip", note: "Waiting on the Tripo fix." }, { fetcher: gh.fetcher });
    expect(r.state).toBe("skipped");
    expect(gh.calls.find((c) => c.path === "/issues/7/labels")?.body).toEqual({ labels: ["skipped"] });
    expect(String(gh.calls.find((c) => c.path === "/issues/7/comments")?.body?.body)).toMatch(/Skipped for now[\s\S]*Waiting on the Tripo fix\./);
    expect(gh.calls.some((c) => c.path.startsWith("/issues/94"))).toBe(false);
    expect(gh.calls.some((c) => c.method === "PATCH")).toBe(false);
  });

  it("Unskip puts a skipped card back where it was", async () => {
    const gh = fakeGitHub({ issues: { 7: issue(7, { labels: ["review", "skipped"] }), 8: issue(8, { labels: ["review", "needs-changes", "skipped"] }) } });
    expect(parseReview(issue(7, { labels: ["review", "skipped"] }), REPO).state).toBe("skipped");
    expect((await decideReview(cfg, { issue: 7, decision: "unskip", note: "" }, { fetcher: gh.fetcher })).state).toBe("waiting");
    expect((await decideReview(cfg, { issue: 8, decision: "unskip", note: "" }, { fetcher: gh.fetcher })).state).toBe("changes");
    expect(gh.calls.some((c) => c.method === "DELETE" && c.path === "/issues/7/labels/skipped")).toBe(true);
  });

  it("puts screenshots attached to an answer on the shots branch and in the comment", async () => {
    const gh = fakeGitHub({ branchExists: true, issues: { 8: issue(8) } });
    await decideReview(
      cfg,
      { issue: 8, decision: "changes", note: "", shots: ["data:image/jpeg;base64,/9j/BBBB"] },
      { fetcher: gh.fetcher, now: new Date("2026-12-03T03:00:00Z"), rand: () => "zz9" },
    );
    expect(gh.calls.find((c) => c.method === "PUT")?.path).toBe("/contents/shots/2026-12-03/review-zz9.jpg");
    expect(String(gh.calls.find((c) => c.path === "/issues/8/comments")?.body?.body)).toContain(
      `![Screenshot 1](https://github.com/${REPO}/blob/claude/review-shots/shots/2026-12-03/review-zz9.jpg?raw=true)`,
    );
  });

  it("loads open items, recent done items and notes, skipping pull requests", async () => {
    const gh = fakeGitHub({
      issues: {
        1: issue(1),
        2: issue(2, { pull_request: {} }),
        3: issue(3, { labels: ["carter-note"], body: '<!-- carter-note {"path":"/w/x"} -->' }),
      },
    });
    const r = await loadReview(cfg, { fetcher: gh.fetcher });
    expect(r.items.map((i) => i.number)).toEqual([1]);
    expect(r.notes).toEqual([expect.objectContaining({ number: 3, path: "/w/x" })]);
  });
});

describe("review item pages", () => {
  const W = "dcbbef70-2ba6-561b-ab0f-d538bd02a5f6";
  const C = "4a5277fa-b067-52cc-b90f-e29171a15604";

  it("finds app pages from links and the meta line, in order, without repeats or outside links", () => {
    const body = [
      `Open [Scenes](https://dm-tool-three.vercel.app/w/${W}/c/${C}/scenes) then the graph:`,
      `https://dm-tool-three.vercel.app/w/${W}/lore/graph.`,
      `Again: https://dm-tool-three.vercel.app/w/${W}/c/${C}/scenes`,
      "Session: https://claude.ai/code and https://supabase.com/dashboard",
      "Local: http://localhost:3000/library?tab=monsters",
    ].join("\n");
    expect(reviewPages(body, { page: "/worlds" })).toEqual([
      "/worlds",
      `/w/${W}/c/${C}/scenes`,
      `/w/${W}/lore/graph`,
      "/library?tab=monsters",
    ]);
    expect(reviewPages("no links here")).toEqual([]);
  });

  it("parseReview fills pages, ignoring screenshot links", () => {
    const item = parseReview(
      {
        number: 1,
        title: "[Review] x",
        body: `<!-- review {"kind":"check","page":"/w/${W}/lore"} -->\nTry https://dm-tool-three.vercel.app/library\n![Phone](https://github.com/${REPO}/blob/claude/review-shots/shots/a.jpg?raw=true)`,
        state: "open",
        html_url: "u",
        updated_at: "2026-12-03T00:00:00Z",
        labels: [],
      },
      REPO,
    );
    expect(item.pages).toEqual([`/w/${W}/lore`, "/library"]);
  });

  it("names pages without their ids", () => {
    expect(pageLabel(`/w/${W}/c/${C}/scenes`)).toBe("scenes");
    expect(pageLabel(`/w/${W}/lore/graph`)).toBe("lore / graph");
    expect(pageLabel(`/play/${C}/guide`)).toBe("player / guide");
    expect(pageLabel(`/w/${W}`)).toBe("world home");
    expect(pageLabel("/library?tab=x")).toBe("library");
  });
});

describe("review text links", () => {
  const W = "dcbbef70-2ba6-561b-ab0f-d538bd02a5f6";
  it("keeps written links so the word opens the place, and names bare app links", () => {
    expect(tidyLinks(`1. Open [Lore](https://dm-tool-three.vercel.app/w/${W}/lore).`)).toBe(`1. Open [Lore](/w/${W}/lore).`);
    expect(tidyLinks("Open [**Plan tonight**](https://dm-tool-three.vercel.app/sample/s/4#step=blocks)")).toBe("Open [**Plan tonight**](/sample/s/4#step=blocks)");
    expect(tidyLinks("[Home](https://dm-tool-three.vercel.app)")).toBe("[Home](/)");
    expect(tidyLinks(`Go to https://dm-tool-three.vercel.app/w/${W}/lore/graph.`)).toBe("Go to “lore / graph”.");
    expect(tidyLinks("See [PR 94](https://github.com/x/y/pull/94) and https://claude.ai/code")).toBe("See [PR 94](https://github.com/x/y/pull/94) and https://claude.ai/code");
    expect(tidyLinks("![Shot](https://x/y.jpg)")).toBe("![Shot](https://x/y.jpg)");
  });
});

describe("review card sign-off", () => {
  it("drops the Generated by Claude Code footer and its rule", () => {
    expect(stripFooter("**Expect:** it works.\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_")).toBe("**Expect:** it works.");
    expect(stripFooter("Steps\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n\nhttps://claude.ai/code/session_01abc")).toBe("Steps");
    expect(stripFooter("Keep --- in the middle\n\nand this.")).toBe("Keep --- in the middle\n\nand this.");
  });
});

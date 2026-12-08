"use server";

import { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { currentReviewConfig, isReviewer } from "./config";
import type { NoteItem, ReviewItem } from "./format";
import { decideReview, fileNote, loadReview } from "./service";

// Errors come back as values: production hides thrown server-action messages.
type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

async function reviewer() {
  const cfg = currentReviewConfig();
  const user = await getUser();
  if (!isReviewer(cfg, user?.email)) throw new Error("Only the reviewer can do that");
  return cfg;
}

const noteInput = z.object({
  text: z.string().trim().min(1).max(10000),
  url: z.string().max(2000),
  title: z.string().max(300).optional(),
  viewport: z.string().max(40).optional(),
  theme: z.enum(["light", "dark"]).optional(),
  shot: z.string().max(4_000_000).nullable().optional(),
});

/** The note box: files Carter's note, with its page and screenshot, as a GitHub issue. */
export async function sendNote(input: z.input<typeof noteInput>): Promise<Result<{ number: number; url: string }>> {
  return attempt(async () => {
    const cfg = await reviewer();
    const r = await fileNote(cfg, noteInput.parse(input));
    return { number: r.number, url: r.url };
  });
}

const decisionInput = z.object({
  issue: z.number().int().positive(),
  decision: z.enum(["approve", "changes", "skip", "unskip"]),
  note: z.string().max(5000),
  shots: z.array(z.string().max(4_000_000)).max(4).optional(),
});

/** Approve, Needs changes, or Skip (set aside, reason optional) on a review item. Needs changes must say what. */
export async function decide(input: z.input<typeof decisionInput>): Promise<Result<{ state: string }>> {
  return attempt(async () => {
    const cfg = await reviewer();
    const d = decisionInput.parse(input);
    if (d.decision === "changes" && !d.note.trim() && !d.shots?.length) throw new Error("Say what needs to change");
    const r = await decideReview(cfg, d);
    return { state: r.state };
  });
}

/** The floating Review panel's data: same as the Review page, fetched when the panel opens. */
export async function reviewList(): Promise<Result<{ items: ReviewItem[]; done: ReviewItem[]; notes: NoteItem[]; repo: string }>> {
  return attempt(async () => {
    const cfg = await reviewer();
    return { ...(await loadReview(cfg)), repo: cfg.repo };
  });
}

"use server";

import fs from "node:fs";
import path from "node:path";
import { LOCAL_MODE } from "@/lib/local-mode";
import { createClient } from "@/lib/supabase/server";
import { feedbackSchema, RateLimit, type Feedback } from "./format";
import { fileFeedbackIssue } from "./github";

// The local app sends notes from its own server (not the browser) to Carter's site. If that fails
// (offline, site down), the note waits in the data folder and goes with the next one.

const DEFAULT_URL = "https://dm-tool-three.vercel.app/api/feedback";

function target(): string | null {
  const v = (process.env.FEEDBACK_URL ?? DEFAULT_URL).trim();
  return v === "off" || !/^https?:\/\//.test(v) ? null : v;
}
function outboxFile() {
  return path.join(process.env.DM_TOOL_DATA ?? path.join(process.cwd(), ".dm-tool-data"), "feedback-outbox.json");
}
function readOutbox(): Feedback[] {
  try {
    const v = JSON.parse(fs.readFileSync(outboxFile(), "utf8"));
    return Array.isArray(v) ? v.slice(-20) : [];
  } catch {
    return [];
  }
}
function writeOutbox(list: Feedback[]) {
  const f = outboxFile();
  if (!list.length) return fs.rmSync(f, { force: true });
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(list.slice(-20)));
}

async function post(url: string, f: Feedback): Promise<"sent" | "rejected" | "retry"> {
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f), signal: AbortSignal.timeout(15_000) });
    if (r.ok) return "sent";
    // 4xx (except rate limits) won't get better by retrying.
    return r.status >= 400 && r.status < 500 && r.status !== 429 ? "rejected" : "retry";
  } catch {
    return "retry";
  }
}

// Online: a few notes per signed-in person per hour, so one stuck tab can't flood the inbox.
const playerLimit = new RateLimit(8, 120);

/** Online site: a signed-in player's note, filed with their name so the DM knows who sent it. */
async function sendOnline(f: Feedback): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return { ok: false, error: "Sign in again, then send it." };
  if (!playerLimit.allow(user.id)) return { ok: false, error: "Lots of notes just now. Try again in an hour." };
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
  const from = profile?.display_name?.trim() || user.email?.split("@")[0] || "a player";
  const labels = f.page?.startsWith("/play") ? ["player-test"] : [];
  const r = await fileFeedbackIssue({ ...f, contact: undefined }, { from, labels });
  if (r === "off") return { ok: false, error: "Feedback isn't switched on for this site yet. Tell your DM directly." };
  if (r === "failed") return { ok: false, error: "Couldn't send it right now. Try again in a minute." };
  return { ok: true };
}

export async function sendFeedback(raw: unknown): Promise<{ ok: boolean; queued?: boolean; error?: string }> {
  const parsed = feedbackSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Write at least a few words." };
  if (!LOCAL_MODE) return sendOnline(parsed.data);
  const url = target();
  if (!url) return { ok: false, error: "Sending feedback is switched off on this computer (FEEDBACK_URL=off)." };

  const waiting = readOutbox();
  const result = await post(url, parsed.data);
  if (result === "rejected") return { ok: false, error: "The feedback inbox didn't accept that note." };
  if (result === "retry") {
    writeOutbox([...waiting, parsed.data]);
    return { ok: true, queued: true };
  }
  // Sent: try the ones that were waiting too.
  const still: Feedback[] = [];
  for (const f of waiting) if ((await post(url, f)) === "retry") still.push(f);
  writeOutbox(still);
  return { ok: true };
}

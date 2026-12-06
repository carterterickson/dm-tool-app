import { NextResponse, type NextRequest } from "next/server";
import { feedbackSchema, issueBody, issueTitle, RateLimit } from "@/features/feedback/format";

// Receives tester notes from copies of the local app and files them as issues in Carter's private
// feedback repo. The GitHub token lives only here (Vercel env) and can only create issues there.

const limit = new RateLimit();
const MAX_BYTES = 16_000;

export async function POST(req: NextRequest) {
  const token = process.env.FEEDBACK_GITHUB_TOKEN;
  const repo = process.env.FEEDBACK_REPO;
  if (!token || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return NextResponse.json({ ok: false, error: "Feedback is switched off." }, { status: 503 });

  const raw = await req.text();
  if (raw.length > MAX_BYTES) return NextResponse.json({ ok: false, error: "That note is too long." }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "Bad request." }, { status: 400 });
  }
  const parsed = feedbackSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Write at least a few words." }, { status: 400 });
  // A filled honeypot looks like success to the bot, and files nothing.
  if (parsed.data.website) return NextResponse.json({ ok: true });

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!limit.allow(ip)) return NextResponse.json({ ok: false, error: "Lots of notes just now. Try again in an hour." }, { status: 429 });

  const api = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const res = await fetch(`${api}/repos/${repo}/issues`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "content-type": "application/json" },
    body: JSON.stringify({ title: issueTitle(parsed.data), body: issueBody(parsed.data), labels: ["tester-feedback", parsed.data.kind] }),
  }).catch(() => null);
  if (!res?.ok) {
    console.error("feedback: GitHub said", res?.status);
    return NextResponse.json({ ok: false, error: "Couldn't file it right now." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

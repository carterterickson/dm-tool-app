import { z } from "zod";

// Tester feedback from the local app (open-source plan, step 3). A copy of the app sends notes to
// Carter's site, which files each one as an issue in a private repo. Nothing here is trusted: the
// text is size-capped, shown as plain text, and can't ping anyone.

export const feedbackSchema = z.object({
  text: z.string().trim().min(3).max(4000),
  page: z.string().trim().max(200).regex(/^\/[^\s]*$/).optional(),
  kind: z.enum(["idea", "bug", "other"]).default("other"),
  contact: z.string().trim().max(200).optional(),
  viewport: z.string().trim().max(20).regex(/^\d{2,5}x\d{2,5}$/).optional(),
  theme: z.enum(["light", "dark"]).optional(),
  version: z.string().trim().max(60).regex(/^[\w.+-]*$/).optional(),
  /** Honeypot: people never see this field, bots fill it. */
  website: z.string().max(200).optional(),
});
export type Feedback = z.infer<typeof feedbackSchema>;

const KIND_LABEL: Record<Feedback["kind"], string> = { idea: "Idea", bug: "Bug", other: "Note" };

/** One line, no markdown or mentions, at most 80 characters. */
export function issueTitle(f: Feedback): string {
  const first = plain(f.text.split("\n")[0] ?? "").slice(0, 70).trim();
  return `${KIND_LABEL[f.kind]}: ${first || "feedback"}`;
}

/** The issue body. Tester text sits in a fenced block, so links, images and @mentions stay inert. */
export function issueBody(f: Feedback, extra: { from?: string } = {}): string {
  const fence = "~~~~~~";
  const text = f.text.replaceAll("~~~", "～～～");
  const facts = [
    // Set by the server from the signed-in player's profile, never typed into the form.
    extra.from && `**From (signed-in player):** \`${extra.from.replace(/[`\r\n]/g, "").slice(0, 80)}\``,
    f.page && `**Page:** \`${f.page.replaceAll("`", "")}\``,
    f.viewport && `**Screen:** ${f.viewport}${f.theme ? `, ${f.theme}` : ""}`,
    f.version && `**App version:** ${f.version}`,
    // Inline code: keeps names like u/some_dm intact, and nothing in it links or pings.
    f.contact && `**Contact (from the tester):** \`${f.contact.replace(/[`\r\n]/g, "")}\``,
  ].filter(Boolean);
  const meta = { kind: f.kind, page: f.page ?? null, viewport: f.viewport ?? null, theme: f.theme ?? null, version: f.version ?? null };
  return [
    `${fence}text`,
    text,
    fence,
    "",
    ...facts,
    "",
    `<!-- tester-feedback ${JSON.stringify(meta).replaceAll("--", "- -")} -->`,
  ].join("\n");
}

/** Strip anything markdown or GitHub would turn into a link, ping or formatting. */
export function plain(s: string): string {
  return s
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[`*_~#>[\]()!|<]/g, "")
    .replace(/@/g, "@​")
    .trim();
}

/**
 * Best-effort limits per server instance: a few notes per address per hour, and a ceiling for
 * everyone, so a script can't flood the inbox. Vercel may run several instances; that's fine.
 */
export class RateLimit {
  private hits = new Map<string, number[]>();
  private all: number[] = [];
  constructor(
    private perKey = 5,
    private total = 60,
    private windowMs = 60 * 60 * 1000,
  ) {}
  allow(key: string, now = Date.now()): boolean {
    const since = now - this.windowMs;
    this.all = this.all.filter((t) => t > since);
    const mine = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (mine.length >= this.perKey || this.all.length >= this.total) {
      this.hits.set(key, mine);
      return false;
    }
    mine.push(now);
    this.all.push(now);
    this.hits.set(key, mine);
    if (this.hits.size > 5000) this.hits.clear();
    return true;
  }
}

import { describe, expect, it } from "vitest";
import { feedbackSchema, issueBody, issueTitle, plain, RateLimit } from "@/features/feedback/format";

const base = { text: "The read-aloud box is cut off on my phone", kind: "bug" as const, page: "/w/:id/c/:id/prep", viewport: "390x844", theme: "dark" as const, version: "abc123" };

describe("tester feedback", () => {
  it("accepts a normal note and rejects junk", () => {
    expect(feedbackSchema.safeParse(base).success).toBe(true);
    expect(feedbackSchema.safeParse({ text: "hi" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...base, text: "x".repeat(4001) }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...base, page: "https://evil.example" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...base, viewport: "<script>" }).success).toBe(false);
  });

  it("keeps tester text inert: no pings, links or broken fences", () => {
    const f = feedbackSchema.parse({ ...base, text: "@carterterickson look ![x](https://evil/img.png)\n~~~\n# heading", contact: "@someone [link](http://x)" });
    const body = issueBody(f);
    expect(body.startsWith("~~~~~~text\n")).toBe(true);
    // The tester's own ~~~ can't close our fence.
    expect(body.split("\n").filter((l) => l.startsWith("~~~")).length).toBe(2);
    expect(body).toContain("**Contact (from the tester):** `@someone [link](http://x)`");
    expect(issueBody(feedbackSchema.parse({ ...base, contact: "u/test_dm`x" }))).toContain("`u/test_dmx`");
    expect(issueTitle(f)).toBe("Bug: @​carterterickson look xhttps://evil/img.png");
  });

  it("names the signed-in player, set by the server, without letting the name break out", () => {
    const body = issueBody(feedbackSchema.parse(base), { from: "Mira`\n# x" });
    expect(body).toContain("**From (signed-in player):** `Mira# x`");
    expect(issueBody(feedbackSchema.parse(base))).not.toContain("From (signed-in player)");
  });

  it("titles stay short and labelled", () => {
    expect(issueTitle(feedbackSchema.parse({ text: "a".repeat(300), kind: "idea" }))).toHaveLength(76);
    expect(plain("a\nb")).toBe("a b");
  });

  it("limits notes per address and overall", () => {
    const r = new RateLimit(2, 3, 1000);
    expect(r.allow("a", 0)).toBe(true);
    expect(r.allow("a", 1)).toBe(true);
    expect(r.allow("a", 2)).toBe(false);
    expect(r.allow("b", 3)).toBe(true);
    expect(r.allow("c", 4)).toBe(false);
    expect(r.allow("a", 2000)).toBe(true);
  });
});

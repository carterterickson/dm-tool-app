"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet, input, label, textarea } from "@/components/ui/styles";
import { sendFeedback } from "./actions";

const KINDS = [
  { id: "idea", text: "Idea" },
  { id: "bug", text: "Something's broken" },
  { id: "other", text: "Other" },
] as const;

/**
 * Send a note to the DM Tool's maker. Text only; nothing from the campaign is attached.
 * Local app: anyone, optional contact. Online (player portal): signed-in players, sent with their name.
 */
/** Any menu can open the feedback panel by dispatching this window event (the player portal's ⋯ menu does). */
export const OPEN_FEEDBACK = "dmt:open-feedback";

export function FeedbackButton({ online = false, triggerClassName = "", children }: { online?: boolean; triggerClassName?: string; /** Trigger content; defaults to the word "Feedback". */ children?: React.ReactNode }) {
  const page = usePathname();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("idea");
  const [text, setText] = useState("");
  const [contact, setContact] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    const show = () => { setMsg(null); setOpen(true); };
    window.addEventListener(OPEN_FEEDBACK, show);
    return () => window.removeEventListener(OPEN_FEEDBACK, show);
  }, []);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
      const r = await sendFeedback({
        text,
        kind,
        page: page.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ":id"),
        contact: contact.trim() || undefined,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        theme: dark ? "dark" : "light",
        version: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev",
      });
      if (!r.ok) return setMsg({ ok: false, text: r.error ?? "Couldn't send." });
      setText("");
      setMsg({ ok: true, text: r.queued ? "Saved. It will send next time you're online." : "Sent. Thank you!" });
    });
  };

  return (
    <>
      <button type="button" className={`min-h-9 shrink-0 rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-text max-sm:ml-auto ${triggerClassName}`} onClick={() => { setMsg(null); setOpen(true); }}>
        {children ?? "Feedback"}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Send feedback" side="right">
        <form onSubmit={send} className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            {online
              ? "Goes straight to your DM, who is building this tool. Ideas, confusing bits and bugs all help."
              : "Goes straight to the person who made this tool, a DM building it for their own table. Ideas for new features are as welcome as bug reports."}
          </p>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">What is it?</legend>
            {KINDS.map((k) => (
              <label key={k.id} className="flex min-h-11 items-center gap-3 text-sm sm:min-h-9">
                <input type="radio" name="kind" checked={kind === k.id} onChange={() => setKind(k.id)} className="size-4 accent-[var(--accent)]" />
                {k.text}
              </label>
            ))}
          </fieldset>
          <label className={label}>
            Your note
            <textarea className={textarea} rows={6} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="What happened, or what would help?" required />
          </label>
          {!online && <label className={label}>
            How to reach you (optional)
            <input className={input} value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} placeholder="Reddit or Discord name, email…" />
          </label>}
          <p className="text-xs text-muted">
            {online
              ? "Sent with your name: your note, this page's address (ids removed), screen size, light or dark, and app version."
              : "Sent: your note, this page's address (ids removed), screen size, light or dark, and app version. Nothing from your campaign."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={button} disabled={pending || text.trim().length < 3}>
              {pending ? "Sending…" : "Send"}
            </button>
            <button type="button" className={buttonQuiet} onClick={() => setOpen(false)}>
              Close
            </button>
            {msg && (
              <p role="status" className={`text-sm ${msg.ok ? "text-good" : "text-bad"}`}>
                {msg.text}
              </p>
            )}
          </div>
        </form>
      </Dialog>
    </>
  );
}

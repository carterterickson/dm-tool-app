"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { RULE_TOPICS, type RuleRow } from "./buddy";
import { draftWorldRules } from "./buddy-ai";
import { addWorldRule, setWorldRule } from "./buddy-actions";
import { plainMentions } from "./ui";

/**
 * World rules (flows workshop Q20): magic, gods, tech, death, travel, calendar and tone. AI drafts
 * rules from the world's lore; each waits as a draft until the DM confirms, edits or drops it.
 * The buddy checks new ideas against the confirmed ones.
 */
export function WorldRules({ worldId, rules: initial, ai, preview = false }: { worldId: string; rules: RuleRow[]; ai: { ready: boolean; why?: string }; preview?: boolean }) {
  const router = useRouter();
  const [rules, setRules] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setRules(initial);
  }
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [, run] = useTransition();
  const drafts = rules.filter((r) => r.status === "draft").length;

  const act = (key: string, fn: () => Promise<{ ok: boolean; error?: string }>, local: () => void) =>
    run(async () => {
      setError("");
      setBusy(key);
      if (preview) {
        local();
        setBusy(null);
        return;
      }
      const r = await fn();
      setBusy(null);
      if (!r.ok) return setError(r.error ?? "That didn't work. Try again.");
      local();
      router.refresh();
    });

  const draft = (topic?: string) =>
    act(
      `draft-${topic ?? "all"}`,
      async () => {
        const r = await draftWorldRules({ worldId, topic: topic as "magic" | undefined });
        if (r.ok) setNote(r.count ? `${r.count} ${r.count === 1 ? "draft" : "drafts"} added. Confirm, edit or drop each one.` : "Your notes don't say enough yet. Add a rule by hand.");
        return r;
      },
      () => {
        if (preview) {
          const add = PREVIEW_DRAFTS.filter((d) => !topic || d.fields.topic === topic).map((d, i) => ({ ...d, id: `preview-draft-${Date.now()}-${i}` }));
          setRules((rs) => [...rs, ...add]);
          setNote(`${add.length} drafts added. Confirm, edit or drop each one.`);
        }
      },
    );

  return (
    <section className="flex flex-col gap-3" aria-labelledby="world-rules-h">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 id="world-rules-h" className="eyebrow">World rules</h2>
          <p className="max-w-2xl text-sm text-muted">The laws of your world. New ideas in the Worldbuild buddy are checked against the confirmed ones.</p>
        </div>
        {ai.ready || preview ? (
          <button type="button" onClick={() => draft()} disabled={busy !== null} className={buttonQuiet}>
            {busy === "draft-all" ? "Reading your lore…" : "Draft rules from my lore"}
          </button>
        ) : (
          <span className="text-sm text-muted">
            {ai.why ?? "AI is off."} You can still add rules by hand. <Link href="/ai" className="text-accent underline">AI settings</Link>
          </span>
        )}
      </div>
      {error && <p role="alert" className="rounded-md border border-bad/40 bg-bad/10 px-3 py-2 text-sm">{error}</p>}
      {(note || drafts > 0) && (
        <p role="status" className="rounded-md border border-accent/40 bg-accent-soft px-3 py-2 text-sm">
          {note || `${drafts} ${drafts === 1 ? "draft waits" : "drafts wait"} for your OK.`}
        </p>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {RULE_TOPICS.map((t) => {
          const mine = rules.filter((r) => (r.fields.topic ?? "") === t.key && r.status !== "retired");
          return (
            <li key={t.key} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4" aria-label={t.label}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col">
                  <h3 className="font-semibold">{t.label}</h3>
                  <p className="text-sm text-muted">{t.ask}.</p>
                </div>
                {(ai.ready || preview) && (
                  <button type="button" onClick={() => draft(t.key)} disabled={busy !== null} className="min-h-9 shrink-0 text-sm text-accent underline disabled:opacity-50">
                    {busy === `draft-${t.key}` ? "Drafting…" : "Draft"}
                  </button>
                )}
              </div>
              {mine.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {mine.map((r) => (
                    <RuleLine
                      key={r.id}
                      r={r}
                      busy={busy === r.id}
                      onConfirm={() => act(r.id, () => setWorldRule({ worldId, id: r.id, action: "confirm" }), () => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "confirmed" } : x))))}
                      onEdit={(text) => act(r.id, () => setWorldRule({ worldId, id: r.id, action: "edit", text }), () => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "confirmed", summary: text, name: text } : x))))}
                      onDrop={() => act(r.id, () => setWorldRule({ worldId, id: r.id, action: "drop" }), () => setRules((rs) => rs.filter((x) => x.id !== r.id)))}
                      worldId={worldId}
                      preview={preview}
                    />
                  ))}
                </ul>
              )}
              <AddRule
                label={t.label}
                busy={busy === `add-${t.key}`}
                onAdd={(text) =>
                  act(
                    `add-${t.key}`,
                    async () => {
                      const r = await addWorldRule({ worldId, topic: t.key, text });
                      if (r.ok) setRules((rs) => [...rs, { id: r.id, name: text, summary: text, status: "confirmed", fields: { topic: t.key } }]);
                      return r;
                    },
                    () => preview && setRules((rs) => [...rs, { id: `preview-${Date.now()}`, name: text, summary: text, status: "confirmed", fields: { topic: t.key } }]),
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RuleLine({ r, busy, onConfirm, onEdit, onDrop, worldId, preview }: { r: RuleRow; busy: boolean; onConfirm: () => void; onEdit: (t: string) => void; onDrop: () => void; worldId: string; preview: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.summary || r.name);
  const draft = r.status === "draft";
  return (
    <li className={`flex flex-col gap-2 rounded-md border px-3 py-2 ${draft ? "border-accent/50 bg-accent-soft" : "border-border"}`}>
      {editing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim().length < 3) return;
            onEdit(text.trim());
            setEditing(false);
          }}
        >
          <label className="sr-only" htmlFor={`rule-${r.id}`}>Rule</label>
          <input id={`rule-${r.id}`} value={text} onChange={(e) => setText(e.target.value)} className={input} autoFocus />
          <div className="flex gap-2">
            <button type="submit" className={button}>Save</button>
            <button type="button" onClick={() => setEditing(false)} className={buttonQuiet}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          <p className="text-sm">
            {draft && <span className="mr-1.5 text-xs font-semibold tracking-wide text-accent uppercase">Draft</span>}
            {r.summary || r.name}
          </p>
          {r.fields.based_on && <p className="text-xs text-muted">Based on {plainMentions(r.fields.based_on)}</p>}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {draft && (
              <button type="button" onClick={onConfirm} disabled={busy} className="min-h-9 font-semibold text-accent underline">
                Confirm
              </button>
            )}
            <button type="button" onClick={() => setEditing(true)} disabled={busy} className="min-h-9 text-muted underline hover:text-text">
              Edit
            </button>
            <button type="button" onClick={onDrop} disabled={busy} className="min-h-9 text-muted underline hover:text-text">
              {draft ? "Drop" : "Remove"}
            </button>
            {!preview && !r.id.startsWith("preview") && (
              <Link href={`/w/${worldId}/lore/${r.id}`} className="inline-flex min-h-9 items-center text-muted underline hover:text-text">
                Open
              </Link>
            )}
          </div>
        </>
      )}
    </li>
  );
}

function AddRule({ label, busy, onAdd }: { label: string; busy: boolean; onAdd: (t: string) => void }) {
  const [text, setText] = useState("");
  return (
    <form
      className="mt-auto flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim().length < 3) return;
        onAdd(text.trim());
        setText("");
      }}
    >
      <label className="sr-only" htmlFor={`add-${label}`}>New rule about {label.toLowerCase()}</label>
      <input id={`add-${label}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a rule…" className={input} />
      <button type="submit" disabled={busy || text.trim().length < 3} className={buttonQuiet}>
        Add
      </button>
    </form>
  );
}

/** Dev preview only: what "Draft rules from my lore" returns for the Saltmarch. */
const PREVIEW_DRAFTS: Omit<RuleRow, "id">[] = [
  { name: "", summary: "Tidecraft costs a memory of the sea; old tidecrafters forget their own names.", status: "draft", fields: { topic: "magic", based_on: "Tidecraft" } },
  { name: "", summary: "Velura answers lighthouse keepers and sailors lost at sea, never the greedy.", status: "draft", fields: { topic: "gods", based_on: "Velura, the Drowned Lantern" } },
  { name: "", summary: "Sails, crossbows and lanterns. No gunpowder anywhere on the coast.", status: "draft", fields: { topic: "tech", based_on: "Saltmarch world rules" } },
  { name: "", summary: "The drowned go to the Drowned Deep and wait there; they can be reached, not raised.", status: "draft", fields: { topic: "death", based_on: "The Drowned Deep" } },
  { name: "", summary: "24 miles a day on foot, 40 by horse, 48 by ship.", status: "draft", fields: { topic: "travel", based_on: "Saltmarch world rules" } },
];

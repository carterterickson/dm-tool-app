"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { button } from "@/components/ui/styles";
import type { MergeChoices, MergeSide, Pick } from "./duplicates";

type Props = {
  worldId: string;
  a: MergeSide;
  b: MergeSide;
  labels: Record<string, string>;
  /** Entry names by id, so link fields ("Home") show the place, not its id. */
  names?: Record<string, string>;
  merge: (input: { worldId: string; keepId: string; dropId: string; choices: MergeChoices }) => Promise<{ id: string }>;
  preview?: boolean;
};

/** Pick, field by field, what the merged entry keeps (T-01.09.02). */
export function MergeForm({ worldId, a, b, labels, names = {}, merge, preview = false }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const keys = [...new Set([...Object.keys(a.fields), ...Object.keys(b.fields), ...Object.keys(a.dmFields), ...Object.keys(b.dmFields)])].filter(
    (k) => (a.fields[k] ?? a.dmFields[k]) !== (b.fields[k] ?? b.dmFields[k]),
  );
  const [c, setC] = useState<MergeChoices>({
    name: "a",
    summary: a.summary ? "a" : "b",
    status: a.status ? "a" : "b",
    md: "both",
    dmMd: "both",
    fields: Object.fromEntries(keys.map((k) => [k, (a.fields[k] ?? a.dmFields[k]) ? "a" : "b"])),
  });
  const row = (key: string, label: string, x: string, y: string, value: Pick | "both", set: (v: Pick | "both") => void, both = false) =>
    x.trim() === y.trim() ? null : (
    <fieldset key={key} className="grid gap-2 border-b border-border py-3 sm:grid-cols-[8rem_1fr_1fr]">
      <legend className="sr-only">{label}</legend>
      <span className="text-sm font-medium text-muted">{label}</span>
      {(["a", "b"] as const).map((p) => (
        <label key={p} className={`flex cursor-pointer gap-2 rounded-md border p-2 text-sm ${value === p ? "border-accent bg-surface-2" : "border-border"}`}>
          <input type="radio" name={key} checked={value === p} onChange={() => set(p)} aria-label={`${label}: keep ${p === "a" ? a.name : b.name}'s`} />
          <span className="min-w-0 break-words whitespace-pre-line">
            <span className="block text-xs text-muted sm:hidden">{p === "a" ? "Keep" : "Merge in"}</span>
            {short(p === "a" ? x : y) || <span className="text-muted">empty</span>}
          </span>
        </label>
      ))}
      {both && (
        <label className={`flex cursor-pointer items-center gap-2 text-sm sm:col-start-2 ${value === "both" ? "font-medium" : "text-muted"}`}>
          <input type="radio" name={key} checked={value === "both"} onChange={() => set("both")} aria-label={`${label}: keep both`} />
          Keep both, one after the other
        </label>
      )}
    </fieldset>
  );
  // Link fields hold ids and text holds @[Name](id) mentions: show names.
  const readable = (t: string) =>
    t
      .replace(/@\[([^\]]+)\]\([0-9a-f-]{36}\)/g, "$1")
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g, (id) => names[id] ?? "an entry that no longer exists");
  const short = (raw: string) => {
    const t = readable(raw);
    return t.length > 240 ? `${t.slice(0, 240)}…` : t;
  };
  const submit = () =>
    start(async () => {
      if (preview) return setMsg(`Preview: would merge ${b.name} into ${a.name}.`);
      try {
        const r = await merge({ worldId, keepId: a.id, dropId: b.id, choices: c });
        router.push(`/w/${worldId}/lore/${r.id}`);
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Merge failed");
      }
    });
  return (
    <div className="flex flex-col gap-2">
      <div className="hidden gap-2 text-xs font-semibold text-muted uppercase sm:grid sm:grid-cols-[8rem_1fr_1fr]">
        <span />
        <span>Keep: {a.name}</span>
        <span>Merge in: {b.name}</span>
      </div>
      {row("name", "Name", a.name, b.name, c.name, (v) => setC({ ...c, name: v as Pick }))}
      {row("summary", "Summary", a.summary, b.summary, c.summary, (v) => setC({ ...c, summary: v as Pick }))}
      {row("status", "Status", a.status, b.status, c.status, (v) => setC({ ...c, status: v as Pick }))}
      {keys.map((k) =>
        row(`f-${k}`, labels[k] ?? k, a.fields[k] ?? a.dmFields[k] ?? "", b.fields[k] ?? b.dmFields[k] ?? "", c.fields[k], (v) => setC({ ...c, fields: { ...c.fields, [k]: v as Pick } })),
      )}
      {row("md", "Notes", a.md, b.md, c.md, (v) => setC({ ...c, md: v }), true)}
      {row("dmMd", "DM notes", a.dmMd, b.dmMd, c.dmMd, (v) => setC({ ...c, dmMd: v }), true)}
      <p className="text-sm text-muted">
        Tags and aliases from both are kept, and “{b.name}” becomes an alias. Every link, appearance, log line, map and handout that pointed at {b.name} will point at the merged entry. {b.name} is archived, not deleted.
      </p>
      <button type="button" onClick={submit} disabled={pending} className={`${button} self-start`}>
        {pending ? "Merging…" : `Merge ${b.name} into ${a.name}`}
      </button>
      {msg && (
        <p role="status" className="text-sm text-muted">
          {msg}
        </p>
      )}
    </div>
  );
}

"use client";

import { GroupedSelect } from "@/components/ui/grouped-select";
import { arcStage } from "@/features/story/arcs";
import Link from "next/link";
import { useRef, useState } from "react";
import { hasFieldTable, hasLineRoll, randomField, randomLine, type CultureSample } from "@/features/create/generators";
import { FieldRoll, NameRoller } from "@/features/create/rollers";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { fieldApplies } from "@/features/blocks/catalog";
import { useFieldAi } from "@/features/ai/field-ai";
import { saveEntity } from "./actions";
import { MentionTextarea } from "./mention-textarea";
import { TYPES, newVisibility, typeDef, type FieldDef } from "./registry";
import type { SearchEntry } from "./search";

export type FormEntity = {
  id: string;
  type: string;
  name: string;
  summary: string;
  status: string;
  aliases: string[];
  tags: string[];
  parent_id: string | null;
  campaign_id: string | null;
  visibility: "dm" | "party" | "players" | "public";
  md: string;
  dmMd: string;
  fields: Record<string, string>;
};

const label = "flex flex-col gap-1 text-sm font-medium";

/** Create/edit form for any entity type, with the type's short template (F-01.01, F-01.02). */
export function EntityForm({
  worldId,
  entity,
  defaultType = "npc",
  defaultName = "",
  defaultCampaignId,
  campaigns,
  index,
  cancelHref,
  back,
  draft,
  cultures = [],
}: {
  /** Where Save goes afterwards instead of the entry (review #542), e.g. Mysteries. */
  back?: string;
  /** The world's cultures, for the name generator. */
  cultures?: CultureSample[];
  worldId: string;
  entity?: FormEntity;
  /** A new entry's starting values, e.g. an AI scene idea the DM picked. */
  draft?: { name: string; summary: string; fields: Record<string, string> };
  defaultType?: string;
  defaultName?: string;
  defaultCampaignId?: string;
  campaigns: { id: string; name: string }[];
  index: SearchEntry[];
  cancelHref: string;
}) {
  const [type, setType] = useState(entity?.type ?? defaultType);
  const def = typeDef(type);
  const places = index.filter((e) => e.type === "location" && e.id !== entity?.id);
  const raw = entity?.fields ?? draft?.fields ?? {};
  // Older PCs saved setup / rising / crisis / payoff; show them as today's stages so a save keeps them.
  const values = raw.arc_stage ? { ...raw, arc_stage: arcStage(raw.arc_stage) } : raw;
  const nameRef = useRef<HTMLInputElement>(null);
  const lineNames = { npcs: index.filter((e) => e.type === "npc").map((e) => e.name), places: index.filter((e) => e.type === "location").map((e) => e.name) };
  const canRollLine = hasLineRoll(type);

  return (
    <form action={saveEntity} className="flex flex-col gap-4">
      <input type="hidden" name="worldId" value={worldId} />
      {entity && <input type="hidden" name="id" value={entity.id} />}
      {back && <input type="hidden" name="back" value={back} />}

      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className={label}>
          Type
          <select name="type" value={type} onChange={(e) => setType(e.target.value)} className={input}>
            {TYPES.filter((t) => t.key !== "inbox" || type === "inbox").map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Name
          <input ref={nameRef} name="name" required maxLength={200} defaultValue={entity?.name ?? draft?.name ?? defaultName} className={input} autoFocus={!entity} />
        </label>
      </div>
      <NameRoller
        key={type}
        type={type}
        cultures={cultures}
        onRoll={(n) => {
          if (nameRef.current) nameRef.current.value = n;
        }}
      />

      <label className={label} htmlFor="ef-summary">
        <span className="flex items-center gap-1">
          Summary
          {canRollLine && <FieldRoll field="summary" label="Summary" roll={() => randomLine(type, Math.random, lineNames)} />}
        </span>
        <input id="ef-summary" name="summary" maxLength={500} defaultValue={entity?.summary ?? draft?.summary} placeholder={def.summaryHint} className={input} />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        {def.statuses.length > 0 && (
          <label className={label}>
            Status
            <select name="status" defaultValue={entity?.status || def.statuses[0]} className={input}>
              {def.statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {def.scope === "campaign" && (
          <label className={label}>
            Campaign
            <select name="campaignId" required defaultValue={entity?.campaign_id ?? defaultCampaignId} className={input}>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {(type === "location" || type === "npc" || type === "item") && (
          <label className={label}>
            {type === "location" ? "Inside" : "Where"}
            <select name="parentId" defaultValue={entity?.parent_id ?? ""} className={input}>
              <option value="">—</option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={label}>
          Who can see it
          <select
            key={entity ? "edit" : type}
            name="visibility"
            defaultValue={entity ? (entity.visibility === "party" || entity.visibility === "players" ? entity.visibility : "dm") : newVisibility(type)}
            className={input}
          >
            <option value="dm">Only me (DM)</option>
            <option value="party">The party</option>
            {entity?.visibility === "players" && <option value="players">Its player only (they hid it)</option>}
          </select>
        </label>
      </div>

      {def.fields.length > 0 && (
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">{def.label} details</legend>
          {/* Hidden fields (a block's scene map) have their own editor: keep them as they are. */}
          {def.fields.filter((f) => f.hidden && values[f.key]).map((f) => (
            <input key={`${type}-${f.key}`} type="hidden" name={`f_${f.key}`} value={values[f.key]} />
          ))}
          {def.fields.filter((f) => !f.hidden && fieldApplies(f, values)).map((f) => (
            <TemplateField key={`${type}-${f.key}`} f={f} type={type} value={values[f.key] ?? ""} index={index} worldId={worldId} />
          ))}
        </fieldset>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium">Notes</span>
        <MentionTextarea
          name="md"
          defaultValue={entity?.md ?? ""}
          index={index}
          worldId={worldId}
          label="Notes"
          rows={8}
          placeholder="Write freely. Type @ to link an NPC, place or anything else. > starts a read-aloud box."
        />
      </div>

      <div className="flex flex-col gap-1 rounded-md border border-dm-only-line bg-dm-only-soft p-3">
        <span className="text-sm font-semibold text-dm-only">DM only</span>
        <MentionTextarea
          name="dmMd"
          defaultValue={entity?.dmMd ?? ""}
          index={index}
          worldId={worldId}
          label="DM-only notes"
          rows={4}
          placeholder="Secrets, plans, what's really going on. Never shown to players."
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          Also known as
          <input name="aliases" defaultValue={entity?.aliases.join(", ")} placeholder="The Grey Lady, Ysa" className={input} />
        </label>
        <label className={label}>
          Tags
          <input name="tags" defaultValue={entity?.tags.join(", ")} placeholder="duskport, smugglers" className={input} />
        </label>
      </div>

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur">
        <button className={button}>{entity ? "Save" : `Create ${def.label}`}</button>
        <Link href={cancelHref} className={buttonQuiet}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

/** What the DM wrote on the form so far, for the AI: name, summary, campaign and every filled field by its label. */
function formContext(form: HTMLFormElement | null | undefined, type: string, skip: string) {
  const data = form ? new FormData(form) : new FormData();
  const def = typeDef(type);
  const known: Record<string, string> = {};
  for (const fd of def.fields) {
    if (fd.key === skip || fd.kind === "link" || fd.kind === "image") continue;
    const v = data
      .getAll(`f_${fd.key}`)
      .map((x) => String(x).replace(/@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g, "$1"))
      .filter((x) => x.trim())
      .join(", ");
    if (v.trim()) known[fd.label] = v.slice(0, 2000);
  }
  return {
    kind: def.label,
    name: String(data.get("name") ?? "").slice(0, 200),
    summary: String(data.get("summary") ?? "").slice(0, 600),
    campaignId: String(data.get("campaignId") ?? "") || null,
    known,
  };
}

/** Text fields the DM has to invent get the AI quill; numbers, dice, links and pictures don't. */
const AI_KINDS = new Set(["text", "long"]);

function TemplateField({ f, type, value, index, worldId }: { f: FieldDef; type: string; value: string; index: SearchEntry[]; worldId: string }) {
  const name = `f_${f.key}`;
  const box = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(value);
  const ai = useFieldAi({
    label: f.label,
    input: () => ({ worldId, ...formContext(box.current?.closest("form"), type, f.key), ask: [{ key: f.key, label: f.label, hint: f.hint ?? "", secret: Boolean(f.dm), long: f.kind === "long" }] }),
    onPick: (text) => {
      if (f.kind === "long") return setLong(text);
      const el = box.current?.closest("form")?.elements.namedItem(name);
      if (el instanceof HTMLInputElement) {
        el.value = text.replace(/\s*\n+\s*/g, " ");
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
    },
  });
  const withAi = AI_KINDS.has(f.kind);
  // DM-only fields keep the same edges as the rest (no inset box): the tag plus tinted inputs mark them. A mention textarea is see-through over its
  // highlight layer, so tint that layer ([data-mirror]), never the textarea itself.
  const cls = f.dm ? "[&_:is(input:not([type=checkbox]),select,textarea)]:border-dm-only-line [&_:is(input:not([type=checkbox]),select,[data-mirror])]:bg-dm-only-soft" : "";
  const title = (
    <span className="flex h-6 items-center gap-2">
      {f.label}
      {f.dm && <span className="text-xs font-semibold text-dm-only">DM only</span>}
      {f.kind === "text" && hasFieldTable(type, f.key) && <FieldRoll field={name} label={f.label} roll={() => randomField(type, f.key, Math.random)} />}
      {withAi && ai.icon}
    </span>
  );
  if (f.kind === "long")
    return (
      <div ref={box} className={`flex flex-col gap-1 text-sm font-medium sm:col-span-2 ${cls}`}>
        {title}
        <MentionTextarea name={name} value={long} onChange={setLong} index={index} worldId={worldId} label={f.label} rows={2} placeholder={f.hint} />
        {ai.list}
      </div>
    );
  if (f.kind === "select" && f.groups)
    return (
      <div className={`${label} ${cls}`}>
        {title}
        <GroupedSelect name={name} label={f.label} groups={f.groups} defaultValue={value} other={f.other} empty="—" fill={f.fills && { field: `f_${f.fills.field}`, values: f.fills.values }} />
      </div>
    );
  if (f.kind === "select")
    return (
      <label className={`${label} ${cls}`}>
        {title}
        <select name={name} defaultValue={value} className={input}>
          <option value="">—</option>
          {f.options?.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
    );
  if (f.kind === "multi") {
    const on = new Set(value.split(",").map((x) => x.trim()));
    return (
      <fieldset className={`flex flex-col gap-1 text-sm font-medium sm:col-span-2 ${cls}`}>
        <legend className="mb-1">{title}</legend>
        <div className="flex flex-wrap gap-1.5">
          {f.options?.map((o) => (
            <label key={o} className="flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-2 font-normal has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="checkbox" name={name} value={o} defaultChecked={on.has(o)} />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (f.kind === "check")
    return (
      <label className={`flex min-h-11 items-center gap-2 text-sm font-medium ${cls}`}>
        <input type="checkbox" name={name} value="yes" defaultChecked={value === "yes"} className="size-5" />
        {title}
      </label>
    );
  if (f.kind === "clock") {
    return (
      <label className={`${label} ${cls}`}>
        {title}
        <input name={name} defaultValue={value} placeholder={f.hint ?? "2/6"} pattern="\d{1,2}\s*/\s*\d{1,2}" inputMode="numeric" className={input} />
      </label>
    );
  }
  if (f.kind === "link") {
    const opts = index.filter((e) => !f.linkTypes || f.linkTypes.includes(e.type));
    return (
      <label className={`${label} ${cls}`}>
        {title}
        <select name={name} defaultValue={value} className={input}>
          <option value="">—</option>
          {opts.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  // htmlFor: the dice button inside the label must not become the labelled control.
  return (
    <div ref={box} className="flex flex-col gap-1">
      <label className={`${label} ${cls}`} htmlFor={`ef-${f.key}`}>
      {title}
      <input
        id={`ef-${f.key}`}
        name={name}
        defaultValue={value}
        placeholder={f.hint}
        type={f.kind === "image" ? "url" : "text"}
        inputMode={f.kind === "number" ? "numeric" : undefined}
        pattern={f.kind === "image" ? "https://.+" : undefined}
        spellCheck={f.kind === "dice" ? false : undefined}
        className={`${input} ${f.kind === "dice" ? "font-mono" : ""}`}
      />
      </label>
      {withAi && ai.list}
    </div>
  );
}

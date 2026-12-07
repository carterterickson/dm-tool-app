"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { button, select } from "@/components/ui/styles";

/** "New request": pick the entry from a dropdown grouped by kind of entry. */
export function EntryPicker({ groups, href, label = "Ask for a 3D model of" }: { groups: { label: string; options: { id: string; name: string }[] }[]; /** "{id}" is replaced with the entry id. */ href: string; label?: string }) {
  const router = useRouter();
  const id = useId();
  const [pick, setPick] = useState("");
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (pick) router.push(href.replace("{id}", pick));
      }}
    >
      <div className="flex min-w-60 flex-1 flex-col gap-1 sm:max-w-sm">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <select id={id} className={select} value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose an entry…</option>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <button type="submit" className={button} disabled={!pick}>
        Start
      </button>
    </form>
  );
}

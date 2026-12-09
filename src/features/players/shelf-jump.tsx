"use client";

import { FilterSelect } from "@/components/ui/filter-select";

/** Phones: a "Jump to" dropdown over the shelves (laptops get the side list instead). */
export function ShelfJump({
  shelves,
  placeholder,
}: {
  placeholder: string;
  shelves: { anchor: string; label: string; count: number; groups: { anchor: string; label: string; count: number }[] }[];
}) {
  return (
    <FilterSelect
      label="Jump to"
      value=""
      onChange={(v) => {
        if (!v) return;
        document.getElementById(v)?.scrollIntoView({ block: "start" });
        history.replaceState(null, "", `#${v}`);
      }}
      groups={[
        { options: [{ value: "", label: placeholder }] },
        ...shelves.map((s) => ({
          label: s.label,
          options: [
            { value: s.anchor, label: `All ${s.label.toLowerCase()}`, count: s.count },
            ...(s.groups.length > 1
              ? s.groups.map((g) => ({ value: g.anchor, label: g.label, count: g.count }))
              : []),
          ],
        })),
      ]}
    />
  );
}

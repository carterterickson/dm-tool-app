import { itemCard, npcTent, pcTent, spellCard, type PrintKind, type Row } from "./cards";
import { CardSheet, TentSheet } from "./print-sheet";
import { PrintToolbar } from "./print-toolbar";

export type PrintProps = {
  base: string;
  backHref: string;
  kind: PrintKind;
  rows: Row[];
  ids: string[];
  spellNames: string;
  spells: { id: string; name: string; summary: string; data: unknown }[];
};

const TYPE_FOR: Record<PrintKind, string> = { tents: "npc", initiative: "pc", items: "item", spells: "" };

/** The whole print page: toolbar on screen, only the sheet on paper. */
export function PrintPage({ base, backHref, kind, rows, ids, spellNames, spells }: PrintProps) {
  const options = rows.filter((r) => r.type === TYPE_FOR[kind]).sort((a, b) => a.name.localeCompare(b.name));
  const chosen = ids.length ? options.filter((o) => ids.includes(o.id)) : options;
  return (
    <div className="min-h-full bg-bg print:bg-white">
      <style>{"@page { margin: 0.4in; } @media print { html, body { background: #fff !important; } }"}</style>
      <PrintToolbar base={base} backHref={backHref} kind={kind} options={options.map((o) => ({ id: o.id, name: o.name }))} chosen={ids} spells={spellNames} />
      <main className="px-4 py-6 print:p-0">
        {kind === "tents" && <TentSheet tents={chosen.map(npcTent)} />}
        {kind === "initiative" && <TentSheet tents={chosen.map(pcTent)} accent="#2f5e8a" />}
        {kind === "items" && <CardSheet cards={chosen.map(itemCard)} />}
        {kind === "spells" &&
          (spells.length ? (
            <CardSheet cards={spells.map(spellCard)} />
          ) : (
            <p className="text-center text-muted">{spellNames ? "No SRD spells matched those names." : "Type some spell names above."}</p>
          ))}
      </main>
    </div>
  );
}

export function readKind(v: unknown): PrintKind {
  return v === "items" || v === "initiative" || v === "spells" ? v : "tents";
}

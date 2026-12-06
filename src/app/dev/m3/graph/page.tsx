import type { Metadata } from "next";
import { PreviewGraph } from "./preview-graph";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { id } from "../../m1/sample";
import { C, index, rows, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("M3 preview: relationships") };

const extra: Record<string, Record<string, string>> = {
  [id(10)]: { member_of: id(30), rank: "Paymaster", relations: `@[Harbormaster Quell](${id(15)}) owes her 300 gp\n@[Mira](${id(51)}) rival` },
  [id(15)]: { member_of: id(30), rank: "Informant" },
  [id(51)]: { relations: `@[Rook](${id(50)}) sister\n@[Ilse](${id(901)}) sister\n@[Old Veska](${id(902)}) mother` },
  [id(50)]: { bonds: `@[Tamsin](${id(52)}) — sailed together on the Gull` },
};

const graphRows = [
  ...rows,
  { id: id(10), name: "Ysolde Varn", type: "npc", fields: {} as Record<string, string> },
  { id: id(901), name: "Ilse", type: "npc", fields: { relations: `@[Pell](${id(903)}) adopted son` } as Record<string, string> },
  { id: id(902), name: "Old Veska", type: "npc", fields: {} as Record<string, string> },
  { id: id(903), name: "Pell", type: "npc", fields: {} as Record<string, string> },
]
  .filter((r) => ["npc", "pc", "faction"].includes(r.type))
  .map((r) => ({ id: r.id, name: r.name, type: r.type, fields: { ...r.fields, ...(extra[r.id] ?? {}) } }));

export default function Page() {
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Relationships</h1>
        <PreviewGraph worldId={W} rows={graphRows} />
      </main>
    </ShellFrame>
  );
}

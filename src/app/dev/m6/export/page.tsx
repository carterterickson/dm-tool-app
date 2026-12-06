import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExportPanel } from "@/features/export/export-panel";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../../m1/sample";
import { m6Rows } from "../sample";

export const metadata: Metadata = { title: pageTitle("Export preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  const entities = m6Rows.map((r) => ({ id: r.id, world_id: W, type: r.type, name: r.name, summary: r.summary, status: r.status, tags: r.tags, fields: r.fields, campaign_id: r.campaign_id ?? null, body: { md: r.summary } }));
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index}>
      <ExportPanel
        worldId={W}
        worldName={worlds[0].name}
        sample={{ world: { id: W, name: worlds[0].name }, tables: { entities, campaigns: worlds[0].campaigns }, errors: [], exportedAt: "" }}
      />
    </ShellFrame>
  );
}

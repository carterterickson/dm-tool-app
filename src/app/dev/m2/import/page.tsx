import type { Metadata } from "next";
import { pageTitle } from "@/lib/site";
import { Frame } from "../frame";
import { ImportPreview } from "../preview";
import { index } from "../sample";

export const metadata: Metadata = { title: pageTitle("Import preview") };

export default function Page() {
  return (
    <Frame>
      <div>
        <p className="text-sm text-muted">Lore</p>
        <h1 className="text-2xl font-semibold tracking-tight">Import notes into The Shattered Coast</h1>
        <p className="text-sm text-muted">Obsidian vaults, Markdown folders and Google Docs. Your files are read in this browser; only the notes you import are saved.</p>
      </div>
      <ImportPreview existing={index.map((e) => ({ id: e.id, name: e.name, aliases: e.aliases }))} />
    </Frame>
  );
}

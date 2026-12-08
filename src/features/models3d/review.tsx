"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { liveAssetsApi } from "@/features/assets/live-api";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import { attachModel, decideModelRequest, deleteModelRequest, setModelBuilding } from "./actions";
import { MAC_FOLDER, slug } from "./brief";
import { kindLabel } from "./catalog";
import type { ModelRequest } from "./data";
import { ModelCard } from "./model-card";
import { StatusChip } from "./queue";
import type { TripoAccount, TripoTry } from "./tripo/data";
import { GenerateButton, isActive, TripoHistory, TripoNotice } from "./tripo-ui";

export type TripoPanel = { account: TripoAccount; tries: TripoTry[]; prompt: string; hasHidden: boolean; hasPortrait: boolean };

const MAX_MODEL_BYTES = 15 * 1024 ** 2;

/** The DM's page for one request: decide, hand it to the Mac, and bring the model back. */
export function ModelReview({ worldId, req, brief, entryHref, modelUrl, tripo }: { worldId: string; req: ModelRequest; brief: string; entryHref: string | null; modelUrl: string | null; tripo: TripoPanel }) {
  const router = useRouter();
  const noteId = useId();
  const [note, setNote] = useState(req.dm_note);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      setError("");
      try {
        await fn();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      }
    });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(brief);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Select the brief and copy it.");
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([brief], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug(req.name)}-brief.md`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const deciding = req.status === "waiting" || req.status === "changes";
  const busy = tripo.tries.some((t) => isActive(t.status));
  const building = req.status === "approved" || req.status === "building";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
      <div className="flex min-w-0 flex-col gap-5">
        <header className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{req.name}</h1>
            <StatusChip status={req.status} dm />
          </div>
          <p className="text-sm text-muted">
            {kindLabel(req.kind)} · {req.campaign_id ? `asked by ${req.author_name}` : "your request"}
            {entryHref && (
              <>
                {" · "}
                <Link href={entryHref} className="text-accent hover:underline">
                  Open the entry
                </Link>
              </>
            )}
          </p>
        </header>

        <TripoNotice />

        {deciding && (
          <section aria-label="Decide" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
            <h2 className="text-base font-semibold">Your call</h2>
            <p className="text-sm text-muted">Approve to add it to the build list. Edit first if you want to add hidden details or fix anything.</p>
            <div className="flex flex-col gap-1">
              <label htmlFor={noteId} className="text-sm font-medium">
                Note to {req.campaign_id ? req.author_name : "yourself"} (optional)
              </label>
              <textarea id={noteId} rows={2} className={textarea} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="What you changed, or what you need from them" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={pending} onClick={() => run(() => decideModelRequest({ id: req.id, verdict: "approved", note }))}>
                Approve
              </button>
              <Link href={`/w/${worldId}/assets/models/${req.id}/edit`} className={buttonQuiet}>
                Edit or add hidden details
              </Link>
              <button type="button" className={buttonQuiet} disabled={pending} onClick={() => run(() => decideModelRequest({ id: req.id, verdict: "changes", note }))}>
                Ask for changes
              </button>
              <button type="button" className={buttonQuiet} disabled={pending} onClick={() => run(() => decideModelRequest({ id: req.id, verdict: "declined", note }))}>
                Not this time
              </button>
            </div>
          </section>
        )}

        {building && (
          <section aria-label="Build it" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
            <h2 className="text-base font-semibold">Build it</h2>
            <div className="flex flex-wrap items-center gap-2">
              <GenerateButton requestId={req.id} account={tripo.account} prompt={tripo.prompt} hasHidden={tripo.hasHidden} hasPortrait={tripo.hasPortrait} busy={busy} again={tripo.tries.length > 0} />
              <button type="button" className={buttonQuiet} onClick={copy}>
                {copied ? "Copied" : "Copy brief"}
              </button>
              <Link href={`/w/${worldId}/assets/models/${req.id}/edit`} className={buttonQuiet}>
                Edit
              </Link>
            </div>
            <p className="text-sm text-muted">Tripo makes the model from the {tripo.hasPortrait ? "entry’s portrait" : "request"} and saves it here. Or build it yourself:</p>
            <details className="rounded-md border border-border">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Build it on your Mac in Blender</summary>
              <div className="flex flex-col gap-3 px-3 pb-3">
                <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
                  <li>Open Blender and connect MCP for Blender (sidebar tab “MCP for Blender”).</li>
                  <li>
                    In Claude with your Mac connected, say <b>“Build the next 3D request”</b>. It saves this brief and the pictures into <code className="text-xs">{`${MAC_FOLDER}/${slug(req.name)}/`}</code>, then builds.
                  </li>
                  <li>When it’s done, add the .glb and one render below.</li>
                </ol>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonQuiet} onClick={download}>
                    Download brief
                  </button>
                  <button type="button" className={buttonQuiet} disabled={pending} onClick={() => run(() => setModelBuilding({ id: req.id, building: req.status !== "building" }))}>
                    {req.status === "building" ? "Back to ready" : "Mark as building"}
                  </button>
                </div>
              </div>
            </details>
          </section>
        )}

        {req.status === "done" && modelUrl && <ModelCard name={req.name} modelUrl={modelUrl} renderUrl={req.renderUrl} tv />}

        {building && <AddModel req={req} onDone={() => router.refresh()} onError={setError} />}
        {req.status === "done" && (
          <details className="rounded-lg border border-border bg-surface">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Try again with Tripo, replace the model, or copy the brief</summary>
            <div className="flex flex-col gap-3 px-4 pb-4">
              <div className="flex flex-wrap gap-2">
                <GenerateButton requestId={req.id} account={tripo.account} prompt={tripo.prompt} hasHidden={tripo.hasHidden} hasPortrait={tripo.hasPortrait} busy={busy} again />
                <button type="button" className={buttonQuiet} onClick={copy}>
                  {copied ? "Copied" : "Copy brief"}
                </button>
                <button type="button" className={buttonQuiet} onClick={download}>
                  Download brief
                </button>
              </div>
              <AddModel req={req} onDone={() => router.refresh()} onError={setError} />
            </div>
          </details>
        )}

        <TripoHistory worldId={worldId} tries={tripo.tries} />

        {req.dm_note && !deciding && <p className="text-sm text-muted">Your note: {req.dm_note}</p>}

        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}

        <button
          type="button"
          className="self-start text-sm text-muted hover:underline"
          disabled={pending}
          onClick={() =>
            run(async () => {
              await deleteModelRequest({ id: req.id });
              router.push(`/w/${worldId}/assets/models`);
            })
          }
        >
          Delete this request
        </button>
      </div>

      <aside aria-label="The brief" className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-4 lg:self-start">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">The brief</h2>
          <span className="text-xs text-muted">What Claude reads in Blender</span>
        </div>
        <pre className="max-h-[75vh] overflow-auto rounded-lg border border-border bg-surface p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">{brief}</pre>
      </aside>
    </div>
  );
}

/** Drop the finished .glb (and a render) from the Mac folder. Both become assets on the entry. */
function AddModel({ req, onDone, onError }: { req: ModelRequest; onDone: () => void; onError: (m: string) => void }) {
  const glbId = useId();
  const pngId = useId();
  const [glb, setGlb] = useState<File | null>(null);
  const [png, setPng] = useState<File | null>(null);
  const [stage, setStage] = useState("");
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      if (!glb) return onError("Choose the .glb file");
      if (glb.size > MAX_MODEL_BYTES) return onError(`The .glb is over 15 MB. Ask Claude to make a lighter web copy.`);
      try {
        setStage("Uploading the model…");
        const model = await liveAssetsApi.upload({ worldId: req.world_id, file: new File([glb], glb.name, { type: "model/gltf-binary" }), asMap: false });
        let renderId: string | null = null;
        if (png) {
          setStage("Uploading the render…");
          renderId = (await liveAssetsApi.upload({ worldId: req.world_id, file: png, asMap: false })).id;
        }
        setStage("Saving…");
        await attachModel({ id: req.id, modelAssetId: model.id, renderAssetId: renderId });
        setStage("");
        onDone();
      } catch (e) {
        setStage("");
        onError(e instanceof Error ? e.message : "Upload failed. Try again.");
      }
    });
  return (
    <section aria-label="Add the finished model" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <h2 className="text-base font-semibold">{req.status === "done" ? "Replace the model" : "Add the finished model"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={glbId} className="text-sm font-medium">
            Web copy (.glb, under 15 MB)
          </label>
          <input id={glbId} type="file" accept=".glb,model/gltf-binary" onChange={(e) => setGlb(e.target.files?.[0] ?? null)} className="text-sm file:mr-3 file:min-h-9 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-3 file:text-sm" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={pngId} className="text-sm font-medium">
            One render (picture, optional)
          </label>
          <input id={pngId} type="file" accept="image/*" onChange={(e) => setPng(e.target.files?.[0] ?? null)} className="text-sm file:mr-3 file:min-h-9 file:rounded-md file:border file:border-border file:bg-surface-2 file:px-3 file:text-sm" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={button} disabled={pending || !glb} onClick={save}>
          {req.status === "done" ? "Replace" : "Add and mark done"}
        </button>
        {stage && <span className="text-sm text-muted">{stage}</span>}
      </div>
      <p className="text-xs text-muted">Only the web copy lives in the app. The .blend and print files stay on your Mac.</p>
    </section>
  );
}

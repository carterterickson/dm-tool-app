"use client";

import { useDisplaySender } from "@/features/display/sender";
import { buttonQuiet } from "@/components/ui/styles";
import { ModelStage } from "./model-stage";

/** The finished model on an entry page: turn it, and (DM) show it on the TV. */
export function ModelCard({ name, modelUrl, renderUrl, tv = false }: { name: string; modelUrl: string; renderUrl?: string | null; tv?: boolean }) {
  const display = useDisplaySender();
  return (
    <section aria-label={`3D model of ${name}`} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">3D model</h2>
        <span className="text-xs text-muted">Drag to turn, pinch or scroll to zoom</span>
        {tv && (
          <button type="button" className={`${buttonQuiet} ml-auto`} onClick={() => display.show({ mode: "model", src: modelUrl, caption: name, poster: renderUrl ?? undefined })}>
            Show on TV
          </button>
        )}
      </div>
      <ModelStage src={modelUrl} poster={renderUrl} alt={`3D model of ${name}`} className="h-72 w-full rounded-md bg-surface-2 sm:h-96" />
    </section>
  );
}

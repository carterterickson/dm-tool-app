import { SoundBoard } from "@/features/audio/sound-board";
import { audioSource, SOURCE_LABEL } from "@/features/audio/links";
import { MOODS } from "../types";
import { Chip, Empty, EntityName, SectionHead, type WbRow } from "../ui";

/** Mood presets mapped to the DM's own links (F-09.04). */
export function SoundView({ worldId, rows }: { worldId: string; rows: WbRow[] }) {
  const sounds = rows.filter((r) => r.type === "mood");
  return (
    <div className="flex flex-col gap-6">
      <SoundBoard sounds={sounds} moods={MOODS} />
      <section className="flex flex-col gap-3">
        <SectionHead title="Linked sounds" worldId={worldId} type="mood" count={sounds.length} />
        {sounds.length === 0 && <Empty>Nothing linked yet. Add a sound with a mood and a YouTube, Spotify, Tabletop Audio or audio-file link.</Empty>}
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {sounds.map((s) => {
            const src = audioSource(s.fields.url);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <EntityName worldId={worldId} row={s} />
                <span className="flex gap-1">
                  {s.fields.mood && <Chip tone="accent">{s.fields.mood}</Chip>}
                  <Chip tone={src ? "plain" : "rival"}>{src ? SOURCE_LABEL[src.kind] : "bad link"}</Chip>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

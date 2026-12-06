import Link from "next/link";
import { button, card, input } from "@/components/ui/styles";
import { getPack } from "@/features/systems";
import type { EncounterRow } from "./data";
import { difficulty, waves, type MonsterInfo } from "./encounter";

const TONE: Record<string, string> = { Low: "text-good", Moderate: "text-accent", High: "text-warn", "Beyond High": "text-bad" };

/** A campaign's encounters with their difficulty against today's party. */
export function EncounterList({
  worldId,
  campaignId,
  encounters,
  monsters,
  party,
  system,
  create,
}: {
  worldId: string;
  campaignId: string;
  encounters: EncounterRow[];
  monsters: Record<string, MonsterInfo>;
  party: { levels: number[]; absent: string[] };
  system?: string;
  create: (form: FormData) => Promise<void>;
}) {
  const pack = getPack(system);
  const base = `/w/${worldId}/c/${campaignId}/encounters`;
  return (
    <div className="flex flex-col gap-4">
      <form action={create} className={`${card} flex flex-wrap items-end gap-2`}>
        <input type="hidden" name="worldId" value={worldId} />
        <input type="hidden" name="campaignId" value={campaignId} />
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
          New encounter
          <input name="name" required maxLength={200} className={input} placeholder="Ambush at the mill" />
        </label>
        <button className={button}>Build it</button>
      </form>
      {encounters.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">No encounters yet. Name one above to open the builder.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
          {encounters.map((e) => {
            const d = difficulty(pack, party.levels, e.groups, monsters);
            const count = e.groups.reduce((a, g) => a + g.count, 0);
            const w = waves(e.groups);
            return (
              <li key={e.id}>
                <Link href={`${base}/${e.id}`} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{e.name}</span>
                    <span className="block text-xs text-muted">
                      {count ? `${count} ${count === 1 ? "monster" : "monsters"}: ${e.groups.map((g) => `${g.count} ${g.name}`).join(", ")}` : "No monsters yet"}
                      {w.length > 0 && ` · waves on round ${w.join(", ")}`}
                    </span>
                  </span>
                  {count > 0 && <span className={`text-sm font-medium ${TONE[d.difficulty] ?? "text-muted"}`}>{d.difficulty}</span>}
                  {e.status && <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">{e.status}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {party.absent.length > 0 && <p className="text-xs text-muted">Difficulty leaves out {party.absent.join(", ")} (absent).</p>}
    </div>
  );
}

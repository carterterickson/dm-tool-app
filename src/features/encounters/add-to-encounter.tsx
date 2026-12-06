import { button, input, select } from "@/components/ui/styles";

/** "Add to encounter" on a Library monster page. A plain form, so it works without JavaScript. */
export function AddToEncounter({
  libId,
  encounters,
  action,
}: {
  libId: string;
  encounters: { id: string; name: string; campaign: string }[];
  action: (form: FormData) => void | Promise<void>;
}) {
  return (
    <section aria-labelledby="add-to-encounter" className="flex flex-col gap-2">
      <h2 id="add-to-encounter" className="eyebrow">
        Add to encounter
      </h2>
      {encounters.length === 0 ? (
        <p className="text-sm text-muted">
          No encounters yet. Make one from a campaign&apos;s Encounters page,
          then add this monster from here.
        </p>
      ) : (
        <form action={action} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="libId" value={libId} />
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-muted">
            Encounter
            <select name="encounterId" className={select} required>
              {encounters.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.campaign ? `${e.name} (${e.campaign})` : e.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-20 flex-col gap-1 text-xs font-medium text-muted">
            How many
            <input
              name="count"
              type="number"
              min={1}
              max={20}
              defaultValue={1}
              className={input}
            />
          </label>
          <button className={button}>Add</button>
        </form>
      )}
    </section>
  );
}

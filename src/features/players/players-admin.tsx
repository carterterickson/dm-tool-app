import Link from "next/link";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import type { RosterRow } from "@/lib/supabase/types-players";
import { CopyButton } from "./copy-button";
import { RevealList } from "./reveal-list";
import { inviteState } from "./wiki";
import { EmptyState } from "@/components/ui/empty-state";

type Action = (form: FormData) => void | Promise<void>;

export type PlayersAdminData = {
  invites: { id: string; token: string; label: string; expires_at: string; max_uses: number | null; uses: number; revoked_at: string | null }[];
  people: RosterRow[];
  pcs: { id: string; name: string; summary: string; status: string }[];
  links: { entity_id: string; user_id: string }[];
  dmNotes: { user_id: string; note: string }[];
  nudges: { id: string; user_id: string; text: string; created_at: string; seen_at: string | null }[];
  syncStats: boolean;
  journals: { id: string; user_id: string; title: string; body: string; privacy: string; created_at: string }[];
  reveal: { id: string; name: string; type: string; visibility: string; tier: string }[];
  /** Server time, so invite states don't flip during render. */
  now: number;
};

export type PlayersAdminActions = {
  createInvite: Action;
  revokeInvite: Action;
  linkPc: Action;
  removePlayer: Action;
  sendNudge: Action;
  saveDmNote: Action;
  setSyncStats: Action;
  setReveal: Action;
};

const h2 = "text-lg font-semibold";
const small = "text-sm text-muted";
// Fixed-width select (the shared input style is full width).
const select = "min-h-11 sm:min-h-9 shrink-0 rounded-md border border-border bg-surface px-2 text-sm text-text";

/** DM's Players page (F-10.01, T-10.02.02, T-10.06.04, T-10.06.06). */
export function PlayersAdmin({
  worldId,
  campaignId,
  origin,
  data,
  actions,
}: {
  worldId: string;
  campaignId: string;
  origin: string;
  data: PlayersAdminData;
  actions: PlayersAdminActions;
}) {
  const now = data.now;
  const ids = (
    <>
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="campaignId" value={campaignId} />
    </>
  );
  const nameOf = (uid: string) => data.people.find((p) => p.user_id === uid)?.display_name || "Player";
  const activeInvites = data.invites.filter((i) => inviteState(i, now) === "active");
  const oldInvites = data.invites.filter((i) => inviteState(i, now) !== "active").slice(0, 5);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Players</h1>
        <p className={small}>Invite players, link them to their characters, and choose what they can see.</p>
      </div>

      {/* Invites */}
      <section aria-label="Invite links" className="flex flex-col gap-3">
        <h2 className={h2}>Invite links</h2>
        <form action={actions.createInvite} className={`${card} flex flex-col gap-3 sm:flex-row sm:items-end`}>
          {ids}
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            Label (optional)
            <input name="label" placeholder="Thursday group" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium sm:w-32">
            Expires in
            <select name="days" defaultValue="14" className={input}>
              <option value="1">1 day</option>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium sm:w-28">
            Max joins
            <input name="maxUses" inputMode="numeric" placeholder="Any" className={input} />
          </label>
          <button className={button}>New invite link</button>
        </form>
        {activeInvites.length === 0 ? (
          <EmptyState compact icon="people" title="No active invite links" hint="Make one above and send it to your group." />
        ) : (
          <ul className="flex flex-col gap-2">
            {activeInvites.map((i) => {
              const url = `${origin}/join/${i.token}`;
              return (
                <li key={i.id} className={`${card} flex flex-col gap-2 py-3`}>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{i.label || "Invite link"}</span>
                    <span className="text-muted">
                      · {i.uses} joined{i.max_uses ? ` of ${i.max_uses}` : ""} · expires{" "}
                      {new Date(i.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input readOnly value={url} aria-label="Invite link" className={`${input} font-mono text-xs`} />
                    <CopyButton text={url} />
                    <form action={actions.revokeInvite}>
                      {ids}
                      <input type="hidden" name="id" value={i.id} />
                      <button className={buttonQuiet}>Revoke</button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {oldInvites.length > 0 && (
          <p className="text-xs text-muted">
            Old links: {oldInvites.map((i) => `${i.label || "link"} (${inviteState(i, now)})`).join(", ")}
          </p>
        )}
      </section>

      {/* People */}
      <section aria-label="Players at the table" className="flex flex-col gap-3">
        <h2 className={h2}>At the table ({data.people.length})</h2>
        {data.people.length === 0 && <EmptyState compact icon="people" title="Nobody has joined yet" hint="Send an invite link." />}
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.people.map((p) => {
            const note = data.dmNotes.find((n) => n.user_id === p.user_id)?.note ?? "";
            const last = data.nudges.find((n) => n.user_id === p.user_id);
            return (
              <li key={p.user_id} className={`${card} flex flex-col gap-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{p.display_name || "Player"}</p>
                    <p className={small}>{p.pcs.map((c) => c.name).join(", ") || "No character linked"}</p>
                  </div>
                  <Link href={`/w/${worldId}/c/${campaignId}/players/view/${p.user_id}`} className={`${buttonQuiet} min-h-9 shrink-0`}>
                    View as
                  </Link>
                </div>
                <form action={actions.sendNudge} className="flex gap-2" aria-label={`Nudge ${p.display_name}`}>
                  {ids}
                  <input type="hidden" name="userId" value={p.user_id} />
                  <input name="text" placeholder="Private nudge: “Your character recognizes this symbol”" aria-label="Nudge text" className={input} />
                  <button className={buttonQuiet}>Send</button>
                </form>
                {last && (
                  <p className="text-xs text-muted">
                    Last nudge: “{last.text}” {last.seen_at ? "· seen" : "· not seen yet"}
                  </p>
                )}
                <form action={actions.saveDmNote} className="flex flex-col gap-2">
                  {ids}
                  <input type="hidden" name="userId" value={p.user_id} />
                  <label className="flex flex-col gap-1 text-sm font-medium text-dm-only">
                    What helps them engage (only you see this)
                    <textarea name="note" defaultValue={note} rows={2} className={`${input} py-2 text-text`} />
                  </label>
                  <div className="flex justify-between gap-2">
                    <button className={`${buttonQuiet} min-h-9`}>Save note</button>
                  </div>
                </form>
                <form action={actions.removePlayer}>
                  {ids}
                  <input type="hidden" name="userId" value={p.user_id} />
                  <button className="text-sm text-muted underline">Remove from campaign</button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      {/* PCs */}
      <section aria-label="Characters" className="flex flex-col gap-3">
        <h2 className={h2}>Who plays whom</h2>
        {data.pcs.length === 0 ? (
          <p className={small}>No PCs in this campaign yet. Add them on the Story page.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
            {data.pcs.map((pc) => {
              const owner = data.links.find((l) => l.entity_id === pc.id)?.user_id ?? "";
              return (
                <li key={pc.id}>
                  <form action={actions.linkPc} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    {ids}
                    <input type="hidden" name="entityId" value={pc.id} />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{pc.name}</span> <span className={small}>{pc.summary}</span>
                    </span>
                    <select name="userId" defaultValue={owner} aria-label={`Player for ${pc.name}`} className={`${select} w-40`}>
                      <option value="">Nobody</option>
                      {data.people.map((p) => (
                        <option key={p.user_id} value={p.user_id}>
                          {p.display_name || "Player"}
                        </option>
                      ))}
                    </select>
                    <button className={`${buttonQuiet} min-h-11`}>Save</button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        <form action={actions.setSyncStats} className="flex items-center gap-2 text-sm">
          {ids}
          <label className="flex items-center gap-2">
            <input type="checkbox" name="sync" defaultChecked={data.syncStats} className="h-5 w-5" />
            Copy AC, HP, initiative and passive Perception from players&apos; sheets to your PC notes
          </label>
          <button className={`${buttonQuiet} min-h-9`}>Save</button>
        </form>
      </section>

      {/* Reveal tiers */}
      <section aria-label="What players can see" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className={h2}>What players can see</h2>
          <p className={small}>
            Name only shows just the name. Partial adds the one-line summary. Full shows the page, never your DM notes.
          </p>
        </div>
        <RevealList rows={data.reveal} hidden={ids} action={actions.setReveal} />
      </section>

      {/* Journals */}
      <section aria-label="Journals shared with you" className="flex flex-col gap-3">
        <h2 className={h2}>Journals shared with you</h2>
        {data.journals.length === 0 ? (
          <p className={small}>Players&apos; private entries stay private. Ones they share show here.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.journals.slice(0, 20).map((j) => (
              <li key={j.id} className={`${card} py-3`}>
                <p className="text-xs text-muted">
                  {nameOf(j.user_id)} · {new Date(j.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ·{" "}
                  {j.privacy === "party" ? "party" : "you only"}
                </p>
                {j.title && <p className="font-medium">{j.title}</p>}
                <p className="line-clamp-3 text-sm whitespace-pre-line">{j.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

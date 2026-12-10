import Link from "next/link";
import type { ReactNode } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import type { RosterRow } from "@/lib/supabase/types-players";
import { AutoSelect } from "./auto-select";
import { CopyButton } from "./copy-button";
import { RevealList } from "./reveal-list";
import { inviteState, TIER_LABEL } from "./wiki";
import { EmptyState } from "@/components/ui/empty-state";
import { readNudge } from "@/features/cockpit/run-blocks";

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
const select = "min-h-11 sm:min-h-9 shrink-0 rounded-md border border-border bg-surface px-2 text-base text-text sm:text-sm";

/** Bar colors for what the party can see, from hidden to full. */
const TIER_BAR: Record<string, string> = { hidden: "bg-surface-2", name: "bg-[var(--heat-1)]", partial: "bg-[var(--heat-2)]", full: "bg-accent" };
/** One steady color per card, picked from the lore type colors by position. */
const TONES = ["var(--type-people)", "var(--type-place)", "var(--type-story)", "var(--type-thing)", "var(--type-divine)", "var(--type-group)"];

/**
 * DM's Players page (F-10.01, T-10.02.02, T-10.06.04, T-10.06.06) as a card per character (layout
 * pick, Dec 6 2026): who plays them, whether they joined, and that player's tools in one place.
 * What the party sees, sharing and invite links sit under the cards.
 */
export function PlayersAdmin({
  worldId,
  campaignId,
  origin,
  data,
  actions,
  liveHref,
  notice,
  children,
}: {
  worldId: string;
  campaignId: string;
  origin: string;
  data: PlayersAdminData;
  actions: PlayersAdminActions;
  /** Opens the live table for phones; shown as the main button beside the title. */
  liveHref?: string;
  /** A notice that belongs under the title (the local app's "still in development" note). */
  notice?: ReactNode;
  /** Sharing cards (handouts, maps, pitches), shown under "What the party can see". */
  children?: ReactNode;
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
  const firstLink = activeInvites[0] ? `${origin}/join/${activeInvites[0].token}` : "";
  const ownerOf = (pcId: string) => data.links.find((l) => l.entity_id === pcId)?.user_id ?? "";
  // Only links to a character shown here count, so a player whose character was archived keeps a card.
  const shownPcs = new Set(data.pcs.map((pc) => pc.id));
  const linked = new Set(data.links.filter((l) => shownPcs.has(l.entity_id)).map((l) => l.user_id));
  const unlinked = data.people.filter((p) => !linked.has(p.user_id));
  const shared = (uid: string) => data.journals.filter((j) => j.user_id === uid).length;
  const tiers = Object.keys(TIER_LABEL).map((k) => ({ key: k, label: TIER_LABEL[k], n: data.reveal.filter((r) => r.tier === k).length }));

  /** Nudge, private note and remove for one player, folded away until needed. */
  const personTools = (uid: string) => {
    const note = data.dmNotes.find((n) => n.user_id === uid)?.note ?? "";
    const last = data.nudges.find((n) => n.user_id === uid);
    return (
      <details className="w-full text-left">
        <summary className="cursor-pointer text-sm font-semibold text-accent">Nudge and notes</summary>
        <div className="flex flex-col gap-3 pt-3">
          <form action={actions.sendNudge} className="flex gap-2" aria-label={`Nudge ${nameOf(uid)}`}>
            {ids}
            <input type="hidden" name="userId" value={uid} />
            <input name="text" placeholder="Private nudge" aria-label="Nudge text" className={input} />
            <button className={buttonQuiet}>Send</button>
          </form>
          {last && (
            <p className="text-xs text-muted">
              Last nudge: “{readNudge(last.text).text}” {last.seen_at ? "· seen" : "· not seen yet"}
            </p>
          )}
          <form action={actions.saveDmNote} className="flex flex-col gap-2">
            {ids}
            <input type="hidden" name="userId" value={uid} />
            <label className="flex flex-col gap-1 text-sm font-medium text-dm-only">
              What helps them engage (only you see this)
              <textarea name="note" defaultValue={note} rows={2} className={`${input} py-2 text-text`} />
            </label>
            <button className={`${buttonQuiet} min-h-9 self-start`}>Save note</button>
          </form>
          <form action={actions.removePlayer}>
            {ids}
            <input type="hidden" name="userId" value={uid} />
            <button className="text-sm text-muted underline">Remove from campaign</button>
          </form>
        </div>
      </details>
    );
  };
  const avatar = (name: string, tone: string) => (
    <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full font-display text-2xl font-bold text-surface" style={{ background: tone }}>
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
  const cardBox = `${card} flex flex-col items-center gap-2.5 border-t-[3px] text-center`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Players</h1>
          <p className={small}>Your table at a glance: who plays whom, who has joined, and what they can see.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Works before anyone joins: "A new player" sees only what the whole party sees (note on #343). */}
          <a id="preview" href={`/play/${campaignId}/preview?as=pc`} className={buttonQuiet} title="Browse the players' portal as a player sees it. Nothing you do there is saved.">
            Preview as a player
          </a>
          {firstLink && <CopyButton text={firstLink} label="Copy invite link" />}
          {liveHref && (
            <a href={liveHref} target="dm-tool-phones" className={button}>
              Share to phones
            </a>
          )}
        </div>
      </div>
      {notice}

      {/* Characters and the people who play them */}
      <section aria-label="Characters" className="flex flex-col gap-3">
        <h2 className="sr-only">Who plays whom</h2>
        {data.pcs.length === 0 && data.people.length === 0 && <EmptyState compact icon="people" title="No characters yet" hint="Add the player characters on the Story page, then send an invite link." />}
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data.pcs.map((pc, i) => {
            const owner = ownerOf(pc.id);
            const tone = TONES[i % TONES.length];
            return (
              <li key={pc.id} className={cardBox} style={{ borderTopColor: tone }}>
                {avatar(pc.name, tone)}
                <div className="flex min-w-0 flex-col">
                  <Link href={`/w/${worldId}/lore/${pc.id}`} className="font-display text-lg font-semibold hover:underline">
                    {pc.name}
                  </Link>
                  {pc.summary && <span className={`${small} line-clamp-2`}>{pc.summary}</span>}
                </div>
                <form action={actions.linkPc} className="w-full">
                  {ids}
                  <input type="hidden" name="entityId" value={pc.id} />
                  <AutoSelect name="userId" defaultValue={owner} aria-label={`Player for ${pc.name}`} className={`${select} w-full`}>
                    <option value="">Nobody yet</option>
                    {data.people.map((p) => (
                      <option key={p.user_id} value={p.user_id}>
                        Played by {p.display_name || "Player"}
                      </option>
                    ))}
                  </AutoSelect>
                </form>
                {owner ? (
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">joined</span>
                ) : (
                  <>
                    <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-muted">{data.people.length ? "no player linked" : "nobody has joined yet"}</span>
                    {/* See this character's portal before anyone plays it (note on #390). */}
                    <a href={`/play/${campaignId}/preview?as=${encodeURIComponent(`pc:${pc.id}`)}`} className="text-sm font-semibold text-accent hover:underline">
                      Preview as {pc.name} →
                    </a>
                  </>
                )}
                {owner && (
                  <>
                    <div className="flex w-full items-center justify-between border-t border-border pt-2.5 text-sm">
                      <span className="text-muted">Journal</span>
                      <span className="font-semibold">{shared(owner)} shared</span>
                    </div>
                    <a href={`/play/${campaignId}/preview?as=${owner}`} className="text-sm font-semibold text-accent hover:underline">
                      View as {nameOf(owner)} →
                    </a>
                    {personTools(owner)}
                  </>
                )}
              </li>
            );
          })}
          {unlinked.map((p) => (
            <li key={p.user_id} className={`${cardBox} border-dashed`}>
              {avatar(p.display_name || "Player", "var(--text-muted)")}
              <div className="flex flex-col">
                <span className="font-display text-lg font-semibold">{p.display_name || "Player"}</span>
                <span className={small}>Joined, no character linked yet</span>
              </div>
              {/* First-time review fix 6: link them right here. */}
              {data.pcs.some((pc) => !ownerOf(pc.id)) ? (
                <form action={actions.linkPc} className="w-full">
                  {ids}
                  <input type="hidden" name="userId" value={p.user_id} />
                  <AutoSelect name="entityId" defaultValue="" aria-label={`Character for ${p.display_name || "Player"}`} className={`${select} w-full`}>
                    <option value="" disabled>Link a character…</option>
                    {data.pcs.filter((pc) => !ownerOf(pc.id)).map((pc) => (
                      <option key={pc.id} value={pc.id}>
                        {pc.name}
                      </option>
                    ))}
                  </AutoSelect>
                </form>
              ) : (
                <Link href={`/w/${worldId}/lore/new?type=pc&campaign=${campaignId}`} className={`${buttonQuiet} w-full`}>
                  Add their character
                </Link>
              )}
              <a href={`/play/${campaignId}/preview?as=${p.user_id}`} className="text-sm font-semibold text-accent hover:underline">
                View as {p.display_name || "Player"} →
              </a>
              {personTools(p.user_id)}
            </li>
          ))}
        </ul>
        <form action={actions.setSyncStats} className="flex flex-wrap items-center gap-2 text-sm">
          {ids}
          <label className="flex items-center gap-2">
            <input type="checkbox" name="sync" defaultChecked={data.syncStats} className="h-5 w-5" />
            Copy AC, HP, initiative and passive Perception from players&apos; sheets to your PC notes
          </label>
          <button className={`${buttonQuiet} min-h-9`}>Save</button>
        </form>
      </section>

      {/* Reveal tiers */}
      <section aria-label="What players can see" className={`${card} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex flex-col">
            <h2 className="font-semibold">What the whole party can see</h2>
            <p className="text-xs text-muted">{tiers.map((t) => `${t.n} ${t.label.toLowerCase()}`).join(" · ")}</p>
          </div>
          <div className="flex h-2.5 min-w-40 flex-1 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={tiers.map((t) => `${t.n} ${t.label}`).join(", ")}>
            {tiers.map((t) => t.n > 0 && <span key={t.key} className={TIER_BAR[t.key] ?? "bg-surface-2"} style={{ flexGrow: t.n, flexBasis: 0 }} />)}
          </div>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-accent">Manage lore</summary>
          <div className="flex flex-col gap-2 pt-3">
            <p className={small}>Name only shows just the name. Partial adds the one-line summary. Full shows the page, never your DM notes.</p>
            <RevealList rows={data.reveal} hidden={ids} action={actions.setReveal} />
          </div>
        </details>
      </section>

      {children}

      {/* Invites */}
      <section aria-label="Invite links" className="flex flex-col gap-3">
        <h2 className={h2}>Invite links</h2>
        {activeInvites.length === 0 ? (
          <EmptyState compact icon="people" title="No active invite links" hint="Make one below and send it to your group." />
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
                    <input readOnly value={url} aria-label="Invite link" className={`${input} font-mono sm:text-xs`} />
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
        <details open={activeInvites.length === 0}>
          <summary className="cursor-pointer text-sm font-semibold text-accent">New invite link</summary>
          <form action={actions.createInvite} className={`${card} mt-3 flex flex-col gap-3 sm:flex-row sm:items-end`}>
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
            <button className={button}>Create link</button>
          </form>
        </details>
        {oldInvites.length > 0 && (
          <p className="text-xs text-muted">
            Old links: {oldInvites.map((i) => `${i.label || "link"} (${inviteState(i, now)})`).join(", ")}
          </p>
        )}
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

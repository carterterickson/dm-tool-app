import { shelfFor } from "@/features/lore/shelves";

/**
 * The app's areas: one list that drives the laptop rail, the phone bar and its More sheet,
 * the sub-pages under each area, and which area a page lights up (navigation audit, Dec 4,
 * fix 11). A new page is placed by adding its path to one area's `match` here; the Up link
 * still lives in parent.ts, and search in pages.ts.
 *
 * Sidebar B from the flows workshop (Dec 6, "Read, make, show"): Campaign in play order
 * (Home, Prep, Run, After, Story), World split into finding (Wiki), making (Workshop) and
 * media (Maps, Assets), then Tools. Keys stay as before where a page only got a new name:
 * "remember" is shown as After, "lore" as Wiki.
 */
export type AreaKey = "home" | "prep" | "run" | "remember" | "story" | "lore" | "workshop" | "maps" | "assets" | "inbox" | "players" | "settings";

export type AreaGroup = "campaign" | "world" | "tools";
export const GROUP_LABELS: Record<AreaGroup, string> = { campaign: "Campaign", world: "World", tools: "Tools" };

export type NavItem = { key: AreaKey; label: string; group: AreaGroup; href?: string; needsCampaign?: boolean };
export type SubItem = { label: string; href: string; /** One plain line on what the page is for, under the area title (first-time review, choice 6 A). */ hint?: string };

/** The sessions the Run and Prep tabs open, so a tap goes straight there (no redirect hop). */
export type SessionTargets = { run?: string; prep?: string };
type Paths = { w: string; c?: string; t?: SessionTargets; /** A session has been played, so the campaign's start steps are behind it. */ started?: boolean };
type Area = {
  key: AreaKey;
  label: string;
  group: AreaGroup;
  /** Where the area's tab goes. Campaign areas fall back to the world overview with no campaign. */
  href: (p: Paths) => string;
  campaign?: boolean;
  /** Paths after /w/<world> (world pages), after /w/<world>/c/<campaign> (campaign pages), or whole (app pages). */
  world?: RegExp[];
  inCampaign?: RegExp[];
  app?: RegExp[];
  /** The area's own pages, listed under it in the laptop rail. */
  subs?: (p: Paths) => SubItem[];
};

const AREAS: Area[] = [
  // Campaign, in play order
  {
    key: "home",
    label: "Home",
    group: "campaign",
    href: ({ w, c }) => c ?? w,
    // Start a campaign (Stage 9) and its session zero live here, not under Prep.
    world: [/^$/, /^\/start(\/|$)/],
    inCampaign: [/^$/, /^\/(start|zero|setup)(\/|$)/],
    subs: ({ w, c, started }) => [
      // Campaign start drops out once a session has been played (first-time review, fix 14).
      ...(c ? [{ label: "Campaign home", href: c }, ...(started ? [] : [{ label: "Campaign start", href: `${c}/start` }])] : []),
      { label: "World overview", href: w },
    ],
  },
  {
    key: "prep",
    label: "Prep",
    group: "campaign",
    campaign: true,
    href: ({ c, t }) => (t?.prep ? `${c}/s/${t.prep}` : `${c}/prep`),
    // A session's own pages follow the session instead (see SessionArea).
    inCampaign: [/^\/(prep|encounters|scenes)(\/|$)/, /^\/s\/[^/]+\/?$/],
    subs: ({ c, t }) => [
      { label: "Next session", href: t?.prep ? `${c}/s/${t.prep}` : `${c}/prep` },
      { label: "Scenes", href: `${c}/scenes` },
      { label: "Encounters", href: `${c}/encounters` },
    ],
  },
  {
    key: "run",
    label: "Run",
    group: "campaign",
    campaign: true,
    href: ({ c, t }) => (t?.run ? `${c}/s/${t.run}/run` : `${c}/run`),
    inCampaign: [/^\/run(\/|$)/, /^\/s\/[^/]+\/run(\/|$)/],
  },
  {
    key: "remember",
    label: "After",
    group: "campaign",
    campaign: true,
    href: ({ c }) => `${c}/remember`,
    inCampaign: [/^\/(remember|chronicle|digest|quiz|ask)(\/|$)/, /^\/s\/[^/]+\/(after|debrief|log|recap)(\/|$)/],
    subs: ({ c }) => [
      { label: "Overview", href: `${c}/remember`, hint: "What happened, and what comes back next time." },
      { label: "Story so far", href: `${c}/chronicle`, hint: "Every session so far, told in order as one story." },
      { label: "Catch-up", href: `${c}/digest`, hint: "A short read of recent sessions, for you or a player who missed one." },
      { label: "Memory quiz", href: `${c}/quiz`, hint: "Quick cards so names and places stick before the next session." },
      { label: "Ask your campaign", href: `${c}/ask`, hint: "Plain questions, answered from your lore, recaps and session logs, with links to where it came from." },
    ],
  },
  {
    key: "story",
    label: "Story",
    group: "campaign",
    campaign: true,
    href: ({ c }) => `${c}/story`,
    // The world turn is the campaign's long game too, so it lives here (and in Prep's world-turn step).
    inCampaign: [/^\/(story|world)(\/|$)/],
    subs: ({ c }) => [
      { label: "Threads and secrets", href: `${c}/story`, hint: "Open questions your players chase, and the secrets behind them." },
      { label: "Character arcs", href: `${c}/story/characters`, hint: "Where each player character is headed, and what has changed for them so far." },
      { label: "Story arcs", href: `${c}/story/arcs`, hint: "The big storylines of the campaign, from first hook to ending." },
      { label: "Mysteries", href: `${c}/story/mysteries`, hint: "Questions with a real answer, and the clues that point to it." },
      { label: "World turn", href: `${c}/world`, hint: "What the world does between sessions while the party is busy elsewhere." },
      { label: "Factions and clocks", href: `${c}/world/trackers#factions-h`, hint: "Everything that moves while the party is away. The world turn reads all of it." },
    ],
  },
  // World: find (Wiki), make (Workshop), media (Maps, Assets)
  {
    key: "lore",
    label: "Wiki",
    group: "world",
    href: ({ w }) => `${w}/lore`,
    world: [/^\/(lore|sites|new)(\/|$)/],
    // Your books and the SRD are the wiki's "everything" shelf; the homebrew workshop and the importer live elsewhere.
    app: [/^\/library(\/e(\/.*)?)?\/?$/],
    subs: ({ w }) => [
      // Wiki pick C (card #569): four tabs at the top; the shelves sit in a list beside the entries.
      { label: "Entries", href: `${w}/lore`, hint: "Everything in your world: people, places, factions, gods and more." },
      { label: "Books and rules", href: "/library", hint: "Monsters, spells and items from your books and the SRD." },
      { label: "Relationships", href: `${w}/lore/graph`, hint: "Who is tied to whom across your world." },
      { label: "Possible duplicates", href: `${w}/lore/duplicates`, hint: "Entries that may be the same thing twice. Merge them or mark them apart." },
    ],
  },
  {
    key: "workshop",
    label: "Workshop",
    group: "world",
    href: ({ w }) => `${w}/build`,
    // Game system lives under Settings; the rest of Worldbuilding is made here.
    world: [/^\/build(?!\/systems)(\/|$)/, /^\/blocks(\/|$)/],
    app: [/^\/library\/monsters(\/|$)/],
    subs: ({ w }) => [
      { label: "Blocks", href: `${w}/blocks`, hint: "Reusable pieces of a session. Pick a few, put them in order, and you're ready to play." },
      { label: "Worldbuilding", href: `${w}/build`, hint: "Guided areas for building the world: peoples, gods, money, travel and more." },
      { label: "World rules", href: `${w}/build/rules`, hint: "The truths of your world that every session should respect." },
      { label: "Homebrew", href: "/library/monsters", hint: "Make your own monsters, items and spells. Pick what you're making, then follow the numbered steps." },
      { label: "Calendar", href: `${w}/build/calendar`, hint: "Your world's months, weeks and holidays, and today's date in the story." },
      { label: "Timeline", href: `${w}/build/timeline`, hint: "What happened when, from ancient history to last session." },
      { label: "Random tables", href: `${w}/build/tables`, hint: "Roll for names, rumors, weather and anything else you need on the spot." },
    ],
  },
  {
    key: "maps",
    label: "Maps",
    group: "world",
    href: ({ w }) => `${w}/maps`,
    world: [/^\/maps(\/|$)/],
  },
  {
    key: "assets",
    label: "Assets",
    group: "world",
    href: ({ w }) => `${w}/assets`,
    world: [/^\/(assets|handouts)(\/|$)/],
    app: [/^\/library\/(import|queue)(\/|$)/],
    subs: ({ w }) => [
      { label: "All assets", href: `${w}/assets`, hint: "Every picture, map, sound and file in this world, in one place." },
      { label: "AI pictures", href: `${w}/assets/pictures`, hint: "Pictures made for your entries. Ask for one from any entry's Pictures button." },
      { label: "3D models", href: `${w}/assets/models`, hint: "Model requests from you and your players, and the finished models." },
      { label: "Handouts", href: `${w}/handouts`, hint: "Letters, posters and clues to hand the table." },
      { label: "Import a PDF", href: "/library/import", hint: "Bring in a book you own. Its monsters, spells and art land in your library." },
      { label: "Import queue", href: "/library/queue", hint: "PDF imports in progress, and what each one found." },
    ],
  },
  // Tools
  {
    key: "inbox",
    label: "Inbox",
    group: "tools",
    href: ({ w }) => `${w}/inbox`,
    world: [/^\/inbox(\/|$)/],
  },
  {
    key: "players",
    label: "Players",
    group: "tools",
    campaign: true,
    href: ({ c }) => `${c}/players`,
    inCampaign: [/^\/(players|approvals)(\/|$)/],
    subs: ({ c }) => [
      { label: "Overview", href: `${c}/players`, hint: "Your table at a glance: who plays whom, who has joined, and what they can see." },
      { label: "Approvals", href: `${c}/approvals`, hint: "Lore that players pitched or that came from your notes. Nothing becomes true until you approve it." },
    ],
  },
  {
    key: "settings",
    label: "Settings",
    group: "tools",
    href: ({ w }) => `${w}/settings`,
    world: [/^\/(settings|import|export|history)(\/|$)/, /^\/build\/systems(\/|$)/],
    app: [/^\/ai(\/|$)/],
    subs: ({ w }) => [
      { label: "All settings", href: `${w}/settings`, hint: "How the app looks and behaves, and the settings for this world." },
      { label: "AI assistant", href: "/ai", hint: "AI answers questions from your notes, drafts options and recaps. It never changes your lore on its own." },
      { label: "Game system", href: `${w}/build/systems`, hint: "The rules your table plays by, so stat blocks and checks match." },
      { label: "Import notes", href: `${w}/import`, hint: "Obsidian vaults, Markdown folders, Google Docs and OneNote. Only the notes you pick are saved." },
      { label: "Export", href: `${w}/export`, hint: "Your world is yours. Download all of it, any time, free." },
      { label: "Changes & trash", href: `${w}/history`, hint: "Every change to this world, and anything deleted, ready to restore." },
    ],
  },
];

/** Areas whose pages open under one title, the menu word, with their pages as tabs (first-time review, choice 4 A). */
export const HEAD_AREAS: AreaKey[] = ["story", "lore", "remember", "workshop", "assets", "players", "settings"];

/** The phone bar: the session loop plus the Wiki for lookups at the table; the rest sit under More, grouped. */
export const PHONE_MAIN: AreaKey[] = ["home", "prep", "run", "lore"];

const paths = (worldId: string, campaignId?: string, t?: SessionTargets): Paths => {
  const w = `/w/${worldId}`;
  return { w, c: campaignId ? `${w}/c/${campaignId}` : undefined, t };
};

/** Same picks as the /run and /prep pages: Run opens the live session, else the next unplayed, else the latest; Prep the next unplayed. */
export function sessionTargets(sessions?: { id: string; number: number; status: string }[]): SessionTargets {
  if (!sessions?.length) return {};
  const asc = [...sessions].sort((a, b) => a.number - b.number);
  const next = asc.find((s) => s.status !== "played");
  const run = asc.find((s) => s.status === "live") ?? next ?? asc[asc.length - 1];
  return { run: run?.id, prep: next?.id };
}

/**
 * The rail's items. Off a campaign's pages, campaign areas open `fallbackCampaignId` (the world's
 * first campaign); with no campaign at all they are marked needsCampaign and the shell hides them
 * (first-time review, choice 2 A).
 */
export function navItems(worldId: string, campaignId?: string, t?: SessionTargets, fallbackCampaignId?: string): NavItem[] {
  const p = paths(worldId, campaignId, t);
  const f = fallbackCampaignId ? paths(worldId, fallbackCampaignId) : undefined;
  return AREAS.map((a) => {
    const needs = a.campaign && !p.c;
    const href = !needs ? a.href(p) : f ? a.href(f) : p.w;
    return { key: a.key, label: a.label, group: a.group, href, needsCampaign: (needs && !f) || undefined };
  });
}

/** The open area's own pages, for the laptop rail. Campaign areas list none without a campaign. */
export function subNav(area: AreaKey | undefined, worldId: string, campaignId?: string, t?: SessionTargets, started = false): SubItem[] {
  const a = AREAS.find((x) => x.key === area);
  const p = { ...paths(worldId, campaignId, t), started };
  if (!a?.subs || (a.campaign && !p.c)) return [];
  return a.subs(p);
}

/** The area a page belongs to, read from its path. */
export function areaFor(pathname: string): AreaKey | undefined {
  const hit = (res: RegExp[] | undefined, s: string) => !!res?.some((r) => r.test(s));
  const app = AREAS.find((a) => hit(a.app, pathname));
  if (app) return app.key;
  const w = pathname.match(/^\/w\/[^/]+(\/.*)?$/);
  if (!w) return undefined;
  const rest = (w[1] ?? "").replace(/\/$/, "");
  const c = rest.match(/^\/c\/[^/]+(\/.*)?$/);
  if (!c) return AREAS.find((a) => hit(a.world, rest))?.key;
  const r = (c[1] ?? "").replace(/\/$/, "");
  return AREAS.find((a) => hit(a.inCampaign, r))?.key;
}

/** The sub-page that matches where you are. On Lore, ?shelf= and ?type= light their shelf. */
export function currentSub(items: SubItem[], pathname: string, search: string): string | undefined {
  const sp = new URLSearchParams(search);
  const shelf = sp.get("shelf") ?? (sp.get("type") ? shelfFor(sp.get("type")!)?.key : undefined);
  const byShelf = shelf ? items.find((i) => i.href === `${pathname}?shelf=${shelf}`)?.href : undefined;
  if (byShelf) return byShelf;
  // A sub link can point at a spot on its page (#factions-h); the page is what counts.
  const path = (href: string) => href.split("#")[0];
  return items.find((i) => path(i.href) === pathname)?.href;
}

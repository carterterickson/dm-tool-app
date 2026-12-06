import { LORE_SHELVES, shelfFor } from "@/features/lore/shelves";

/**
 * The app's areas: one list that drives the laptop rail, the phone bar and its More sheet,
 * the sub-pages under each area, and which area a page lights up (navigation audit, Dec 4,
 * fix 11). A new page is placed by adding its path to one area's `match` here; the Up link
 * still lives in parent.ts, and search in pages.ts.
 *
 * Grouped by the play loop (Carter's choice 1): This campaign, Your world, Tools.
 */
export type AreaKey = "home" | "prep" | "run" | "remember" | "lore" | "story" | "turn" | "maps" | "assets" | "library" | "players" | "settings";

export type AreaGroup = "campaign" | "world" | "tools";
export const GROUP_LABELS: Record<AreaGroup, string> = { campaign: "This campaign", world: "Your world", tools: "Tools" };

export type NavItem = { key: AreaKey; label: string; group: AreaGroup; href?: string; needsCampaign?: boolean };
export type SubItem = { label: string; href: string };

/** The sessions the Run and Prep tabs open, so a tap goes straight there (no redirect hop). */
export type SessionTargets = { run?: string; prep?: string };
type Paths = { w: string; c?: string; t?: SessionTargets };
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
  // This campaign
  {
    key: "home",
    label: "Home",
    group: "campaign",
    href: ({ w, c }) => c ?? w,
    world: [/^$/, /^\/inbox(\/|$)/],
    inCampaign: [/^$/],
    subs: ({ w, c }) => [
      ...(c ? [{ label: "Campaign home", href: c }] : []),
      { label: "Ideas inbox", href: `${w}/inbox` },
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
    inCampaign: [/^\/(prep|setup|zero|encounters|scenes)(\/|$)/, /^\/s\/[^/]+\/?$/],
    subs: ({ c, t }) => [
      { label: "Next session", href: t?.prep ? `${c}/s/${t.prep}` : `${c}/prep` },
      { label: "Scenes", href: `${c}/scenes` },
      { label: "Encounters", href: `${c}/encounters` },
      { label: "Session zero", href: `${c}/zero` },
      { label: "Setup steps", href: `${c}/setup` },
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
    label: "Remember",
    group: "campaign",
    campaign: true,
    href: ({ c }) => `${c}/remember`,
    inCampaign: [/^\/(remember|chronicle|digest|quiz|ask)(\/|$)/, /^\/s\/[^/]+\/(debrief|log|recap)(\/|$)/],
    subs: ({ c }) => [
      { label: "Overview", href: `${c}/remember` },
      { label: "Story so far", href: `${c}/chronicle` },
      { label: "Catch-up", href: `${c}/digest` },
      { label: "Memory quiz", href: `${c}/quiz` },
      { label: "Ask your campaign", href: `${c}/ask` },
    ],
  },
  // Your world
  {
    key: "lore",
    label: "Lore",
    group: "world",
    href: ({ w }) => `${w}/lore`,
    // Game system lives under Settings; the rest of Worldbuilding stays here.
    world: [/^\/(lore|sites|new)(\/|$)/, /^\/build(?!\/systems)(\/|$)/],
    subs: ({ w }) => [
      { label: "All lore", href: `${w}/lore` },
      ...LORE_SHELVES.map((s) => ({ label: s.label, href: `${w}/lore?shelf=${s.key}` })),
      { label: "Relationships", href: `${w}/lore/graph` },
      { label: "Possible duplicates", href: `${w}/lore/duplicates` },
      { label: "Worldbuilding", href: `${w}/build` },
    ],
  },
  {
    key: "story",
    label: "Story",
    group: "world",
    campaign: true,
    href: ({ c }) => `${c}/story`,
    inCampaign: [/^\/story(\/|$)/],
    subs: ({ c }) => [
      { label: "Threads and secrets", href: `${c}/story` },
      { label: "Character Arcs", href: `${c}/story/characters` },
      { label: "Story arcs", href: `${c}/story/arcs` },
      { label: "Mysteries", href: `${c}/story/mysteries` },
    ],
  },
  {
    key: "turn",
    label: "World turn",
    group: "world",
    campaign: true,
    href: ({ c }) => `${c}/world`,
    inCampaign: [/^\/world(\/|$)/],
    subs: ({ c }) => [
      { label: "World turn", href: `${c}/world` },
      { label: "Factions and clocks", href: `${c}/world/trackers#factions-h` },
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
    subs: ({ w }) => [
      { label: "All assets", href: `${w}/assets` },
      { label: "Handouts", href: `${w}/handouts` },
    ],
  },
  // Tools
  {
    key: "library",
    label: "Library",
    group: "tools",
    href: () => "/library",
    app: [/^\/library(\/|$)/],
    subs: () => [
      { label: "Browse", href: "/library" },
      { label: "Homebrew workshop", href: "/library/monsters" },
      { label: "Import a PDF", href: "/library/import" },
      { label: "Import queue", href: "/library/queue" },
    ],
  },
  {
    key: "players",
    label: "Players",
    group: "tools",
    campaign: true,
    href: ({ c }) => `${c}/players`,
    inCampaign: [/^\/(players|approvals)(\/|$)/],
    subs: ({ c }) => [
      { label: "Overview", href: `${c}/players` },
      { label: "Approvals", href: `${c}/approvals` },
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
      { label: "All settings", href: `${w}/settings` },
      { label: "AI assistant", href: "/ai" },
      { label: "Game system", href: `${w}/build/systems` },
      { label: "Import notes", href: `${w}/import` },
      { label: "Export", href: `${w}/export` },
      { label: "Changes & trash", href: `${w}/history` },
    ],
  },
];

/** The four areas a DM reaches for most on a phone; the rest sit under More, grouped. */
export const PHONE_MAIN: AreaKey[] = ["home", "prep", "run", "remember"];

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

export function navItems(worldId: string, campaignId?: string, t?: SessionTargets): NavItem[] {
  const p = paths(worldId, campaignId, t);
  return AREAS.map((a) => {
    const needs = a.campaign && !p.c;
    return { key: a.key, label: a.label, group: a.group, href: needs ? p.w : a.href(p), needsCampaign: needs || undefined };
  });
}

/** The open area's own pages, for the laptop rail. Campaign areas list none without a campaign. */
export function subNav(area: AreaKey | undefined, worldId: string, campaignId?: string, t?: SessionTargets): SubItem[] {
  const a = AREAS.find((x) => x.key === area);
  const p = paths(worldId, campaignId, t);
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
  if (shelf) return items.find((i) => i.href === `${pathname}?shelf=${shelf}`)?.href;
  return items.find((i) => i.href === pathname)?.href;
}

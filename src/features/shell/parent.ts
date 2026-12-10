/**
 * The page one step up from the current one, read from its path, for the "← Lore" link
 * the shell draws above every page below a tab (Carter, Dec 2: "back links everywhere").
 * Tab roots return null: the nav already shows where you are.
 * It's the parent page, not browser history, so it works from a shared link or a fresh tab.
 */
export type Parent = { href: string; label: string };

/** "page": the page draws its own back link, with a better label (an entry's name, "NPCs"). */
export type ParentRule = Parent | null | "page";
type Rule = [RegExp, (m: RegExpMatchArray) => ParentRule];

const W = String.raw`/w/([^/]+)`;
const C = String.raw`/w/([^/]+)/c/([^/]+)`;
const rx = (s: string) => new RegExp(`^${s}/?$`);
const root = () => null;
const page = () => "page" as const;

const RULES: Rule[] = [
  // AI settings sit under Settings but outside any world, so the rail is the way up.
  [/^\/ai\/?$/, root],

  // Library
  [/^\/library\/?$/, root],
  [/^\/review\/?$/, root],
  [/^\/library\/import\/auto\/?$/, () => ({ href: "/library/import", label: "Import" })],
  [/^\/library\/queue\/?$/, () => ({ href: "/library/import", label: "Import" })],
  [/^\/library\/[^/]+(\/.*)?$/, () => ({ href: "/library", label: "Books and rules" })],

  // Campaign pages (more specific than the world rules below)
  [rx(C), root], // Home
  [rx(`${C}/(prep|story|world|run|remember|players)`), root],
  [rx(`${C}/story/[^/]+`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/story`, label: "Story" })],
  [rx(`${C}/world/[^/]+`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/world`, label: "World turn" })],
  [rx(`${C}/encounters/[^/]+`), page],
  [rx(`${C}/(encounters|scenes)`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/prep`, label: "Prep" })],
  // Start a campaign (Stage 9): session zero and the setup steps hang off it.
  [rx(`${C}/start`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}`, label: "Home" })],
  [rx(`${C}/(setup|zero)`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/start`, label: "Campaign start" })],
  [rx(`${C}/(chronicle|digest|quiz|ask)`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/remember`, label: "After" })],
  [rx(`${C}/approvals`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/players`, label: "Players" })],
  [rx(`${C}/players/.+`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/players`, label: "Players" })],
  [rx(`${C}/s/[^/]+/run`), root], // the Run cockpit
  // A session's pages go up to Home before it's played; SessionArea switches them to After once played.
  [rx(`${C}/s/[^/]+`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}`, label: "Home" })],
  [rx(`${C}/s/([^/]+)/(after|debrief|log|recap)`), (m) => ({ href: `/w/${m[1]}/c/${m[2]}/remember`, label: "After" })],

  // World pages
  [rx(W), root],
  [rx(`${W}/(lore|inbox|maps|assets|settings)`), root],
  [rx(`${W}/start`), (m) => ({ href: `/w/${m[1]}`, label: "World" })],
  [rx(`${W}/lore/(merge/.+|duplicates|[^/]+/edit|[^/]+/history)`), page],
  [rx(`${W}/lore/(new|graph)`), (m) => ({ href: `/w/${m[1]}/lore`, label: "Wiki" })],
  [rx(`${W}/new`), (m) => ({ href: `/w/${m[1]}/lore`, label: "Wiki" })], // redirects to lore/new
  [rx(`${W}/lore/[^/]+`), page],
  [rx(`${W}/build/systems`), (m) => ({ href: `/w/${m[1]}/settings`, label: "Settings" })],
  [rx(`${W}/build`), root], // Workshop
  [rx(`${W}/blocks`), root],
  [rx(`${W}/blocks/new`), (m) => ({ href: `/w/${m[1]}/blocks`, label: "Blocks" })],
  [rx(`${W}/build/.+`), (m) => ({ href: `/w/${m[1]}/build`, label: "Workshop" })],
  [rx(`${W}/(import|export|history)`), (m) => ({ href: `/w/${m[1]}/settings`, label: "Settings" })],
  [rx(`${W}/sites/[^/]+`), (m) => ({ href: `/w/${m[1]}/maps`, label: "Maps" })],
  [rx(`${W}/maps/[^/]+`), (m) => ({ href: `/w/${m[1]}/maps`, label: "Maps" })],
  [rx(`${W}/handouts`), (m) => ({ href: `/w/${m[1]}/assets`, label: "Assets" })],
  [rx(`${W}/assets/models`), (m) => ({ href: `/w/${m[1]}/assets`, label: "Assets" })],
  [rx(`${W}/assets/pictures`), (m) => ({ href: `/w/${m[1]}/assets`, label: "Assets" })],
  [rx(`${W}/assets/models/.+`), page],
  [rx(`${W}/print`), (m) => ({ href: `/w/${m[1]}`, label: "World overview" })],

  // Player portal: every tab is a root; the wiki's entries go back to the wiki.
  [/^\/play\/?$/, root],
  [rx(`/play/([^/]+)/wiki/[^/]+`), (m) => ({ href: `/play/${m[1]}/wiki`, label: "Wiki" })],
  [rx(`/play/([^/]+)/models/.+`), (m) => ({ href: `/play/${m[1]}/models`, label: "3D models" })],
  [rx(`/play/([^/]+)/rules/.+`), (m) => ({ href: `/play/${m[1]}/rules`, label: "Books and rules" })],
  [rx(`/play/([^/]+)/rules`), (m) => ({ href: `/play/${m[1]}/wiki`, label: "Wiki" })],
  [rx(`/play/[^/]+(/(live|wiki|maps|character|aids|handouts|recaps|journal|party|pitch|models|more))?`), root],
  [rx(`/play/([^/]+)/guide`), (m) => ({ href: `/play/${m[1]}/more`, label: "More" })],
];

/** The rule for a path: a parent, null on a tab root, or "page" when the page draws its own. */
export function parentRule(pathname: string): ParentRule | undefined {
  for (const [re, f] of RULES) {
    const m = pathname.match(re);
    if (m) return f(m);
  }
  return undefined;
}

/** The parent the shell should draw, or null when it draws nothing. */
export function parentOf(pathname: string): Parent | null {
  const r = parentRule(pathname);
  return r && r !== "page" ? r : null;
}

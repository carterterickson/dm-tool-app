/**
 * Every page a DM can go to, with words people might type for it, so search (Ctrl K)
 * finds pages and features, not only Lore entries (navigation audit, Dec 4, fix 1).
 * Campaign pages need a campaign; they're left out when none is picked.
 */
export type PageEntry = { label: string; area: string; href: string; keywords: string };

type Def = { label: string; area: string; path: string; keywords: string; campaign?: boolean };

const DEFS: Def[] = [
  // Campaign
  { label: "Campaign home", area: "Home", path: "", campaign: true, keywords: "home dashboard next session sessions party threads overview prep sheet prepare plan" },
  { label: "Prep the next session", area: "Prep", path: "/prep", campaign: true, keywords: "prep next session sheet steps plan prepare" },
  { label: "Scenes", area: "Prep", path: "/scenes", campaign: true, keywords: "scene agenda plan" },
  { label: "Encounters", area: "Prep", path: "/encounters", campaign: true, keywords: "encounter combat fight monsters cr build" },
  { label: "Campaign start", area: "Home", path: "/start", campaign: true, keywords: "start campaign invite players pitch session -1 session minus one first meeting" },
  { label: "Session zero", area: "Home", path: "/zero", campaign: true, keywords: "session 0 safety tools lines veils expectations goals party links world pieces" },
  { label: "Campaign setup steps", area: "Home", path: "/setup", campaign: true, keywords: "setup wizard pitch truths starting place threats" },
  { label: "Run the table (cockpit)", area: "Run", path: "/run", campaign: true, keywords: "run cockpit live play initiative combat dice music off-script lifeline" },
  { label: "After the session", area: "After", path: "/remember", campaign: true, keywords: "after remember recap debrief last session log consequences cooldown" },
  { label: "Story so far (all recaps)", area: "After", path: "/chronicle", campaign: true, keywords: "chronicle recaps story so far all recaps" },
  { label: "Catch-up on recent sessions", area: "After", path: "/digest", campaign: true, keywords: "digest catch up summary last sessions recap" },
  { label: "Memory quiz", area: "After", path: "/quiz", campaign: true, keywords: "quiz flashcards names memory" },
  { label: "Ask your campaign", area: "After", path: "/ask", campaign: true, keywords: "ask question ai notes answer search" },
  { label: "Story: threads and secrets", area: "Story", path: "/story", campaign: true, keywords: "story threads secrets clues" },
  { label: "Story arcs", area: "Story", path: "/story/arcs", campaign: true, keywords: "arcs storyline beats" },
  { label: "Character arcs", area: "Story", path: "/story/characters", campaign: true, keywords: "characters character arcs pc arcs spotlight goals" },
  { label: "Mysteries", area: "Story", path: "/story/mysteries", campaign: true, keywords: "mysteries three clue conclusions clue map foreshadowing puzzles" },
  { label: "World turn", area: "Story", path: "/world", campaign: true, keywords: "world turn threats fronts clocks factions renown rumors agendas living" },
  { label: "News sheet for players", area: "Story", path: "/world/news", campaign: true, keywords: "news sheet newspaper broadsheet rumors" },
  { label: "Players", area: "Players", path: "/players", campaign: true, keywords: "players invite links portal visibility who plays whom live table" },
  { label: "Approvals", area: "Players", path: "/approvals", campaign: true, keywords: "approvals pitches proposals accept player lore ai suggestions transcript" },
  // World
  { label: "World overview", area: "Home", path: "", keywords: "world home campaigns archive" },
  { label: "All lore", area: "Wiki", path: "/lore", keywords: "lore entries wiki notes all search" },
  { label: "View the wiki as players", area: "Wiki", path: "/lore?as=players", keywords: "players see view as players player wiki what players know" },
  { label: "Start a campaign", area: "Home", path: "/start", keywords: "new campaign start a campaign add campaign create campaign" },
  { label: "NPCs", area: "Wiki", path: "/lore?type=npc", keywords: "npc npcs people characters" },
  { label: "Places", area: "Wiki", path: "/lore?type=location", keywords: "places locations towns" },
  { label: "Relationships web", area: "Wiki", path: "/lore/graph", keywords: "relationships graph web links" },
  { label: "Possible duplicates", area: "Wiki", path: "/lore/duplicates", keywords: "duplicates merge copies" },
  { label: "Blocks", area: "Workshop", path: "/blocks", keywords: "blocks building block encounter scene fight talk chase puzzle trap heist strong start hook" },
  { label: "New block", area: "Workshop", path: "/blocks/new", keywords: "new block make create encounter scene" },
  { label: "Worldbuilding", area: "Workshop", path: "/build", keywords: "worldbuilding peoples pantheon gods magic economy cosmos" },
  { label: "Calendar", area: "Workshop", path: "/build/calendar", keywords: "calendar date months moons holidays" },
  { label: "Timeline", area: "Workshop", path: "/build/timeline", keywords: "timeline history ages" },
  { label: "Random tables", area: "Workshop", path: "/build/tables", keywords: "random tables names taverns weather roll" },
  { label: "Sound and music", area: "Workshop", path: "/build/sound", keywords: "sound music ambience mood audio" },
  { label: "Game system", area: "Settings", path: "/build/systems", keywords: "game system 5e rules light settings" },
  { label: "Print table aids", area: "Wiki", path: "/print", keywords: "print name tents initiative cards pdf" },
  { label: "Import notes", area: "Settings", path: "/import", keywords: "import obsidian markdown google docs onenote" },
  { label: "Export this world", area: "Settings", path: "/export", keywords: "export backup markdown json download" },
  { label: "Changes & trash", area: "Settings", path: "/history", keywords: "history changes trash restore deleted undo" },
  { label: "Ideas inbox", area: "Inbox", path: "/inbox", keywords: "inbox ideas capture idea shelf voice note photo of notes" },
  { label: "Settings", area: "Settings", path: "/settings", keywords: "settings preferences options archive delete world calm mode display" },
  { label: "Maps", area: "Maps", path: "/maps", keywords: "maps battle map fog world map" },
  { label: "Assets", area: "Assets", path: "/assets", keywords: "assets images portraits tokens upload files" },
  { label: "Handouts", area: "Assets", path: "/handouts", keywords: "handouts letters posters tv reveal" },
];

const APP: PageEntry[] = [
  { label: "Library: rules, monsters, spells, items", area: "Wiki", href: "/library", keywords: "library rules monsters spells items stat blocks compendium srd" },
  { label: "Homebrew workshop", area: "Workshop", href: "/library/monsters", keywords: "homebrew monster maker custom stat block" },
  { label: "Import from a PDF", area: "Assets", href: "/library/import", keywords: "pdf import rulebook book" },
  { label: "AI settings", area: "Settings", href: "/ai", keywords: "ai settings assistant switches budget cap privacy" },
  { label: "Your worlds", area: "Home", href: "/worlds", keywords: "worlds home sample world switch" },
  { label: "How to run a session", area: "Guide", href: "/guide", keywords: "guide help how to tutorial" },
];

/** The pages for this world (and campaign, when one is picked). */
export function pageIndex(worldId: string, campaignId?: string): PageEntry[] {
  const w = `/w/${worldId}`;
  const c = campaignId ? `${w}/c/${campaignId}` : undefined;
  const world = DEFS.filter((d) => !d.campaign || c).map((d) => ({
    label: d.label,
    area: d.area,
    href: d.campaign ? `${c}${d.path}` : `${w}${d.path}`,
    keywords: d.keywords,
  }));
  return [...world, ...APP];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Pages whose name or keywords match every word typed (by word prefix), best first. */
export function matchPages(pages: PageEntry[], query: string, limit = 5): PageEntry[] {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(" ");
  const scored = pages
    .map((p) => {
      const label = norm(p.label);
      const all = `${label} ${norm(p.keywords)}`.split(" ");
      if (!words.every((w) => all.some((t) => t.startsWith(w)))) return null;
      const score = label.startsWith(q) ? 3 : label.split(" ").some((t) => t.startsWith(words[0])) ? 2 : 1;
      return { p, score };
    })
    .filter((x): x is { p: PageEntry; score: number } => !!x)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.p);
}

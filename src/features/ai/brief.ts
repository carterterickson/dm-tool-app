// The campaign brief (AI prompt rewrite, Dec 2026): one block of context every AI button sends,
// built from whatever this DM's own world and campaign hold. Pure, so it is unit-tested.
//
// It works for any world: each section appears only when the DM has written something for it,
// and a nearly empty world gets a short brief that says so, so the model invents freely but
// stays inside the little that exists. It is sent as a cached system block, so a run of AI
// calls in one prep sitting pays full price for it once.

import type { SourceEntity, SourceSession } from "./retrieve";

export type BriefInput = {
  world: { name: string };
  campaign: { name: string; summary: string; currentPlaceId?: string | null };
  entities: SourceEntity[];
  sessions: SourceSession[];
};

/** "full" for idea and prep buttons; "lite" (tone, rules, names, limits) for small one-line asks. */
export type BriefLevel = "full" | "lite";

const MENTION = /@\[([^\]\n]{1,200})\]\([0-9a-f-]{36}\)/g;
/** Mentions as plain names, one line, trimmed to `n` characters at a word break. */
export function clip(v: string | undefined | null, n: number): string {
  const s = (v ?? "").replace(MENTION, "$1").replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), n - 20))}…`;
}
/** A multi-line field as short list items. */
function items(v: string | undefined, max: number, n = 160): string[] {
  return (v ?? "")
    .split(/\n|;\s*/)
    .map((l) => clip(l.replace(/^[-*•]\s*/, ""), n))
    .filter(Boolean)
    .slice(0, max);
}
/** Ends with one stop: "Who did it?" stays, "Strike on Lamp Night." doesn't get a second period. */
const stop = (s: string) => (/[.!?…]$/.test(s) ? s : `${s}.`);
const f = (e: SourceEntity, k: string) => e.fields[k] ?? e.dmFields?.[k] ?? "";

const SYSTEMS: Record<string, string> = {
  dnd5e: "D&D 5th edition, 2024 rules (Player's Handbook, Dungeon Master's Guide, Monster Manual 2024)",
  "rules-light": "a rules-light system: simple numbers, no 5e stat blocks",
};

const DEAD = new Set(["dead", "retired", "destroyed", "resolved", "dropped", "archived", "abandoned"]);
const HOT = { hot: 0, open: 1, cooling: 2 } as Record<string, number>;

/** Sample names the DM already uses, so new names match the world's sound. */
export function namingSamples(entities: SourceEntity[], max = 24): { given: string[]; places: string[]; people: string[] } {
  const cultures = entities.filter((e) => e.type === "culture");
  const split = (v: string) => v.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  const given = [...new Set(cultures.flatMap((c) => [...split(f(c, "given_names")), ...split(f(c, "family_names"))]))].slice(0, max);
  const placesFromCultures = cultures.flatMap((c) => split(f(c, "place_names")));
  const places = [...new Set([...placesFromCultures, ...entities.filter((e) => e.type === "location").map((e) => e.name)])].slice(0, max);
  // Each person with who they are (their open role or summary), so a new idea never recasts them (judge run, Dec 10).
  const who = (e: SourceEntity) => clip(e.fields.role || e.summary || "", 50);
  const people = entities
    .filter((e) => e.type === "npc" || (e.type === "pc" && !DEAD.has(e.status)))
    .map((e) => {
      const tag = e.type === "pc" ? "player character" : who(e);
      return tag ? `${e.name} (${tag})` : e.name;
    })
    .slice(0, max);
  return { given, places, people };
}

/** How much the DM has written: drives the "sparse world" note. */
export function richness(entities: SourceEntity[], sessions: SourceSession[]): "empty" | "sparse" | "rich" {
  const real = entities.filter((e) => !["inbox", "campaign_guide", "setting", "block"].includes(e.type));
  if (real.length === 0 && !sessions.some((s) => s.recap.trim())) return "empty";
  if (real.length < 6) return "sparse";
  return "rich";
}

type Section = { title: string; lines: string[] };

/**
 * The brief as the model reads it, or "" when there is nothing to say beyond the names.
 * Every section is capped so the whole brief stays near 1,500 tokens on a big world.
 */
export function campaignBrief(input: BriefInput, level: BriefLevel = "full"): string {
  const { entities: all, sessions } = input;
  const live = all.filter((e) => !DEAD.has(e.status));
  const guide = all.find((e) => e.type === "campaign_guide");
  const setting = all.find((e) => e.type === "setting");
  const out: Section[] = [];

  // What game, what world, what kind of story.
  const game = SYSTEMS[setting ? f(setting, "system") : ""] ?? SYSTEMS.dnd5e;
  const head = [
    `Game: ${game}.`,
    `World: ${input.world.name}${setting?.summary ? `. ${clip(setting.summary, 240)}` : ""}`,
    setting && f(setting, "tech") ? `Technology: ${clip(f(setting, "tech"), 160)}` : "",
    setting && f(setting, "laws") ? `Laws and customs everyone knows: ${clip(f(setting, "laws"), 300)}` : "",
    `Campaign: ${input.campaign.name}${input.campaign.summary ? `. Pitch: ${clip(input.campaign.summary, 300)}` : guide?.summary ? `. Pitch: ${clip(guide.summary, 300)}` : ""}`,
  ].filter(Boolean);
  // "Your table" on Start a campaign (usage test pick, Dec 10): pitch foes and rewards at this party.
  const size = guide ? f(guide, "party_size") : "";
  const startLevel = guide ? f(guide, "start_level") : "";
  if (size || startLevel) head.push(`The table: ${[size ? `${size} ${size === "1" ? "player" : "players"}` : "", startLevel ? `characters start at level ${startLevel}` : ""].filter(Boolean).join(", ")}. Scale foes, DCs and rewards to that.`);
  out.push({ title: "The game", lines: head });

  const feel = [
    guide && f(guide, "genre") ? `Genre statement (the table's north star): ${clip(f(guide, "genre"), 400)}` : "",
    guide && f(guide, "tone") ? `Tone: ${clip(f(guide, "tone"), 300)}` : "",
    guide && f(guide, "genre_favorites") ? `Stories the players love: ${items(f(guide, "genre_favorites"), 5, 120).join("; ")}` : "",
    ...(guide && f(guide, "features") ? [`Setting features: ${items(f(guide, "features"), 6, 140).join("; ")}`] : []),
  ].filter(Boolean);
  if (feel.length) out.push({ title: "Tone and genre (match this; don't drift to generic fantasy)", lines: feel });

  const truths = all.filter((e) => e.type === "lore" && e.tags.includes("truth")).map((e) => clip(e.summary || e.name, 200)).slice(0, 7);
  const givens = guide ? items(f(guide, "givens"), 6) : [];
  if (truths.length || givens.length) out.push({ title: "Truths everyone at the table knows (never contradict)", lines: [...truths, ...givens] });

  // World rules (Stage 6 worldbuilding buddy): confirmed ones only; drafts wait for the DM.
  const rules = all
    .filter((e) => e.type === "world_rule" && e.status !== "draft")
    .map((e) => clip(`${e.fields.topic ? `${e.fields.topic}: ` : ""}${e.summary || e.name}`, 220))
    .slice(0, 10);
  if (rules.length) out.push({ title: "World rules (how this world works; never break them)", lines: rules });

  const lines = guide ? items(f(guide, "lines"), 10, 120) : [];
  const veils = guide ? items(f(guide, "veils"), 10, 120) : [];
  if (lines.length || veils.length)
    out.push({
      title: "Table limits (hard rules)",
      lines: [
        lines.length ? `Lines, never in the game, not even implied: ${lines.join("; ")}` : "",
        veils.length ? `Veils, may happen only off screen, never described: ${veils.join("; ")}` : "",
      ].filter(Boolean),
    });

  const names = namingSamples(all);
  const nameLines = [
    names.given.length ? `Personal names in use: ${names.given.join(", ")}` : "",
    names.people.length ? `Existing people: ${names.people.join(", ")}` : "",
    names.places.length ? `Existing places: ${names.places.join(", ")}` : "",
  ].filter(Boolean);
  if (nameLines.length) out.push({ title: "Naming style (new names should sound like these; an existing person keeps their role, and a new person never gets an existing person's first name or a player character's name)", lines: nameLines });

  if (level === "full") {
    const pcs = all.filter((e) => e.type === "pc" && !DEAD.has(e.status) && (!e.status || e.status === "active" || e.status === "absent"));
    if (pcs.length)
      out.push({
        title: "The player characters (the story is about them)",
        lines: pcs.slice(0, 8).map((p) => {
          const bits = [
            f(p, "player") ? `played by ${clip(f(p, "player"), 30)}` : "",
            p.status === "absent" ? "missing this week" : "",
            f(p, "goals") ? `wants: ${clip(f(p, "goals"), 120)}` : "",
            f(p, "arc_question") ? `arc: ${clip(f(p, "arc_question"), 120)}` : "",
            f(p, "arc_stage") ? `stage: ${f(p, "arc_stage")}` : "",
            f(p, "obstacle") ? `in the way: ${clip(f(p, "obstacle"), 120)}` : "",
            f(p, "struggle") || f(p, "fears") ? `inner struggle: ${clip(f(p, "struggle") || f(p, "fears"), 100)}` : "",
            f(p, "ties") ? `cares about: ${clip(f(p, "ties"), 100)}` : "",
            f(p, "enjoys") ? `player enjoys: ${clip(f(p, "enjoys"), 60)}` : "",
            f(p, "include") ? `include them by: ${clip(f(p, "include"), 100)}` : "",
          ].filter(Boolean);
          return `${p.name}${p.summary ? ` (${clip(p.summary, 60)})` : ""}${bits.length ? `: ${bits.join("; ")}` : ""}`;
        }),
      });

    // Open arcs only (planned or active), the active ones first, so a dropped plot never takes a slot.
    const arcs = live
      .filter((e) => e.type === "arc" && (!e.status || e.status === "active" || e.status === "planned"))
      .sort((a, b) => Number(b.status === "active") - Number(a.status === "active"))
      .slice(0, 3);
    const threads = live
      .filter((e) => e.type === "thread" && e.status in HOT)
      .sort((a, b) => (HOT[a.status] ?? 9) - (HOT[b.status] ?? 9))
      .slice(0, 8);
    if (arcs.length || threads.length)
      out.push({
        title: "Open story",
        lines: [
          ...arcs.map((a) => `Storyline "${a.name}": ${clip(f(a, "question") || a.summary, 160)}${f(a, "stakes") ? ` Stakes: ${clip(f(a, "stakes"), 140)}` : ""}`),
          ...threads.map((t) => [`Thread (${t.status}): ${stop(clip(t.summary || t.name, 140))}`, f(t, "stakes") ? `If nobody acts: ${stop(clip(f(t, "stakes"), 120))}` : "", f(t, "deadline") ? `By ${clip(f(t, "deadline"), 30)}.` : ""].filter(Boolean).join(" ")),
        ],
      });

    const factions = live
      .filter((e) => e.type === "faction")
      .sort((a, b) => Number(!!f(b, "goal_short_1") || !!f(b, "plan")) - Number(!!f(a, "goal_short_1") || !!f(a, "plan")))
      .slice(0, 6);
    if (factions.length)
      out.push({
        title: "Factions in motion",
        lines: factions.map((x) => {
          const goals = [f(x, "goal_short_1"), f(x, "goal_short_2")].filter(Boolean).map((g) => clip(g, 100));
          return [
            `${x.name}${f(x, "role") ? ` (${f(x, "role")})` : ""}:`,
            f(x, "goal") ? `Long-term: ${stop(clip(f(x, "goal"), 120))}` : "",
            goals.length ? `Now: ${stop(goals.join("; "))}` : "",
            f(x, "plan") ? `Next move: ${stop(clip(f(x, "plan"), 120))}` : "",
            f(x, "method") ? `Method: ${stop(clip(f(x, "method"), 80))}` : "",
          ].filter(Boolean).join(" ");
        }),
      });

    const played = sessions.filter((s) => s.recap.trim()).sort((a, b) => b.number - a.number).slice(0, 2);
    const here = input.campaign.currentPlaceId ? all.find((e) => e.id === input.campaign.currentPlaceId) : undefined;
    if (played.length || here)
      out.push({
        title: "Story so far (newest first)",
        lines: [
          here ? `The party is at ${here.name}${here.summary ? ` (${clip(here.summary, 100)})` : ""}.` : "",
          ...played.map((s) => `Session ${s.number}${s.title ? ` "${clip(s.title, 60)}"` : ""}: ${clip(s.recap, s === played[0] ? 700 : 350)}`),
        ].filter(Boolean),
      });
  }

  const r = richness(all, sessions);
  if (r !== "rich")
    out.push({
      title: "How much exists",
      lines: [
        r === "empty"
          ? "This world is brand new: almost nothing is written yet. Invent freely within the game, pitch and tone above, and keep each invention small and easy for the DM to change."
          : "This world is still young: only a little is written. Build on every name and fact here, invent the rest, and keep inventions easy for the DM to change.",
      ],
    });

  return out
    .filter((s) => s.lines.length)
    .map((s) => `## ${s.title}\n${s.lines.map((l) => `- ${l}`).join("\n")}`)
    .join("\n\n");
}

/** One lore entry in full for a prompt: summary, every filled field, notes and DM notes. */
export function entryText(e: SourceEntity, names?: Map<string, string>): string {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const fields = Object.entries({ ...e.fields, ...(e.dmFields ?? {}) })
    .filter(([, v]) => v?.trim())
    // Link fields hold an entry id; show its name, or drop it when the name isn't known.
    .map(([k, v]) => [k, UUID.test(v.trim()) ? (names?.get(v.trim()) ?? "") : v] as const)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${clip(v, 400)}`);
  // The secret text repeats the DM-only fields as "key: value" lines; keep only the free notes.
  const dmKeys = Object.keys(e.dmFields ?? {});
  const dmNotes = (e.secret ?? "").split("\n").filter((l) => !dmKeys.some((k) => l.startsWith(`${k}: `))).join("\n");
  return [
    `${e.name} (${e.type}${e.status ? `, ${e.status}` : ""})`,
    e.summary ? `Summary: ${clip(e.summary, 300)}` : "",
    ...fields,
    e.md.trim() ? `Notes: ${clip(e.md, 1500)}` : "",
    dmNotes.trim() ? `DM-only notes: ${clip(dmNotes, 800)}` : "",
  ].filter(Boolean).join("\n");
}

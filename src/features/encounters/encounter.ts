// Encounter builder (F-04.05). An encounter is an entity whose "foes" field holds one
// monster group per line, so it stays readable in the plain entity editor too:
//   4 × Goblin Warrior @lib:<compendium id> (CR 1/4, round 3) — archers stay at range
// Pure helpers only: parsing, difficulty math through the system pack, and combatants.

import type { NewCombatant } from "@/features/combat/combat";
import { formatCr, monsterCombatants, type MonsterData } from "@/features/compendium/monster";
import type { PackStatBlock, SystemPack } from "@/features/systems/pack";
import { roll, type Rng } from "@/lib/dice";

export type FoeGroup = {
  count: number;
  name: string;
  /** Compendium entry id, when the group came from the library. */
  libId: string | null;
  cr: number | null;
  /** Custom groups only: numbers the DM typed. */
  hp: number | null;
  ac: number | null;
  /** 1 = there from the start; higher = a wave that arrives on that round. */
  round: number;
  tactics: string;
};

/** What the builder and the cockpit know about a library monster. */
export type MonsterInfo = { id: string; name: string; cr: number | null; xp: number | null; hp: number | null; ac: number | null; type: string; data: MonsterData | null };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const LINE = new RegExp(`^(?:(\\d{1,2})\\s*[×xX*]?\\s+)?(.+?)(?:\\s+@lib:(${UUID}))?(?:\\s*\\(([^)]*)\\))?(?:\\s+[—–-]{1,2}\\s+(.*))?$`);

/** "1/4" → 0.25, "2" → 2. */
export function parseCr(text: string): number | null {
  const t = text.trim();
  const frac = t.match(/^1\/(2|4|8)$/);
  if (frac) return 1 / Number(frac[1]);
  const n = Number(t);
  return t !== "" && Number.isFinite(n) && n >= 0 && n <= 30 ? n : null;
}

export function parseGroup(line: string): FoeGroup | null {
  const m = line.trim().match(LINE);
  if (!m || !m[2].trim()) return null;
  const g: FoeGroup = { count: Math.max(1, Math.min(20, Number(m[1] ?? 1))), name: m[2].trim(), libId: m[3] ?? null, cr: null, hp: null, ac: null, round: 1, tactics: (m[5] ?? "").trim() };
  for (const part of (m[4] ?? "").split(",")) {
    const [k, ...rest] = part.trim().split(/\s+/);
    const v = rest.join(" ");
    const key = (k ?? "").toLowerCase();
    if (key === "cr") g.cr = parseCr(v);
    else if (key === "hp" && Number(v) > 0) g.hp = Math.round(Number(v));
    else if (key === "ac" && Number(v) > 0) g.ac = Math.round(Number(v));
    else if (key === "round" && Number(v) >= 1) g.round = Math.min(20, Math.round(Number(v)));
  }
  return g;
}

export function parseFoes(text: string | undefined | null): FoeGroup[] {
  return (text ?? "")
    .split("\n")
    .map(parseGroup)
    .filter((g): g is FoeGroup => !!g);
}

export function formatGroup(g: FoeGroup): string {
  const notes = [
    g.cr !== null ? `CR ${formatCr(g.cr)}` : "",
    !g.libId && g.hp ? `HP ${g.hp}` : "",
    !g.libId && g.ac ? `AC ${g.ac}` : "",
    g.round > 1 ? `round ${g.round}` : "",
  ].filter(Boolean);
  const name = g.name.replace(/[()\n]/g, " ").trim();
  const tactics = g.tactics.replace(/\n/g, " ").trim();
  return `${g.count} × ${name}${g.libId ? ` @lib:${g.libId}` : ""}${notes.length ? ` (${notes.join(", ")})` : ""}${tactics ? ` — ${tactics}` : ""}`;
}

export const formatFoes = (groups: FoeGroup[]) => groups.map(formatGroup).join("\n");

/** Most monster groups one encounter holds (the builder saves at most this many). */
export const MAX_GROUPS = 30;

/**
 * Add a library monster to an encounter's groups: more of the same opening group when it is
 * already there (up to 20), else a new group at the end. Null when that would pass the
 * builder's limit of MAX_GROUPS.
 */
export function addMonster(groups: FoeGroup[], m: { libId: string; name: string; cr: number | null }, count: number): FoeGroup[] | null {
  const n = Math.max(1, Math.min(20, Math.round(count)));
  const i = groups.findIndex((g) => g.libId === m.libId && g.round === 1);
  if (i >= 0) return groups.map((g, j) => (j === i ? { ...g, count: Math.min(20, g.count + n) } : g));
  if (groups.length >= MAX_GROUPS) return null;
  return [...groups, { count: n, name: m.name, libId: m.libId, cr: m.cr, hp: null, ac: null, round: 1, tactics: "" }];
}

/** Rounds that bring a wave, in order (round 1 is the opening). */
export function waves(groups: FoeGroup[]): number[] {
  return [...new Set(groups.map((g) => g.round).filter((r) => r > 1))].sort((a, b) => a - b);
}

/** Party profile from the PC list (T-12.03.02): levels from "Tiefling warlock 3"; absent PCs left out. */
export function partyProfile(pcs: { name: string; summary: string; status: string }[]) {
  const playing = pcs.filter((p) => !["retired", "dead"].includes(p.status));
  const here = playing.filter((p) => p.status !== "absent");
  return {
    levels: here.map((p) => Number(p.summary.match(/(\d{1,2})\s*$/)?.[1] ?? 1)).map((l) => Math.min(20, Math.max(1, l))),
    absent: playing.filter((p) => p.status === "absent").map((p) => p.name),
  };
}

/** A bare stat block that carries only what the encounter math reads. */
function mathBlock(g: FoeGroup, info: MonsterInfo | undefined): PackStatBlock {
  const cr = info?.cr ?? g.cr;
  return {
    name: g.name,
    rank: cr,
    rankLabel: formatCr(cr),
    hp: info?.hp ?? g.hp,
    defense: info?.ac ?? g.ac,
    initBonus: 0,
    speed: "",
    attacks: [],
    traits: [],
    extra: info?.xp ? [["XP", String(info.xp)]] : [],
    missing: [],
  };
}

/** Live difficulty (T-04.05.02). Every group counts, waves included. */
export function difficulty(pack: SystemPack, levels: number[], groups: FoeGroup[], monsters: Record<string, MonsterInfo>) {
  const foes = groups.flatMap((g) => Array.from({ length: g.count }, () => mathBlock(g, g.libId ? monsters[g.libId] : undefined)));
  const unrated = groups.filter((g) => (g.libId ? monsters[g.libId]?.cr : g.cr) == null).map((g) => g.name);
  return { ...pack.encounter(levels, foes), unrated };
}

/** XP for one creature of a group, for the row label. */
export function groupXp(pack: SystemPack, g: FoeGroup, info: MonsterInfo | undefined): number {
  return pack.encounter([1], [mathBlock(g, info)]).spent;
}

/**
 * Tracker entries for one group (T-04.05.06). Library monsters use their stat block; custom
 * groups use the typed HP and AC. With `rollHp`, each creature rolls its hit dice instead
 * of taking the average. Tactics ride along as the combatant's note.
 */
export function groupCombatants(g: FoeGroup, info: MonsterInfo | undefined, startAt = 1, opts: { rollHp?: boolean; rng?: Rng } = {}): NewCombatant[] {
  const note = (extra?: string) => [g.tactics, extra].filter(Boolean).join(" · ") || undefined;
  if (info?.data) {
    const rolled = opts.rollHp && info.data.hit_points_roll;
    return monsterCombatants(info.id, info.data, g.count, startAt).map((c) => {
      let hp = c.hpMax ?? 1;
      if (rolled) {
        try {
          hp = Math.max(1, roll(String(info.data!.hit_points_roll).replace(/\s/g, ""), opts.rng).total);
        } catch {
          // Keep the average when the dice text can't be read.
        }
      }
      return { ...c, hp, hpMax: hp, note: note(c.note) };
    });
  }
  const hp = g.hp ?? info?.hp ?? 10;
  return Array.from({ length: g.count }, (_, i) => ({
    name: g.count > 1 || startAt > 1 ? `${g.name} ${startAt + i}` : g.name,
    side: "foe" as const,
    hp,
    hpMax: hp,
    ac: g.ac ?? info?.ac ?? null,
    compendiumId: g.libId ?? undefined,
    group: g.count > 1 ? `${g.libId ?? g.name.toLowerCase()}:${startAt}` : undefined,
    note: note(g.hp ? undefined : "HP is a guess: no stat block"),
  }));
}

/** Everything for one round's arrivals, numbered after creatures already in the fight. */
export function roundCombatants(
  groups: FoeGroup[],
  round: number,
  monsters: Record<string, MonsterInfo>,
  already: { name: string; compendiumId?: string }[],
  opts: { rollHp?: boolean; rng?: Rng } = {},
): NewCombatant[] {
  const seen = new Map<string, number>();
  const out: NewCombatant[] = [];
  for (const g of groups.filter((x) => x.round === round)) {
    const key = g.libId ?? g.name.toLowerCase();
    const before = seen.get(key) ?? already.filter((c) => (g.libId ? c.compendiumId === g.libId : c.name.toLowerCase().startsWith(g.name.toLowerCase()))).length;
    out.push(...groupCombatants(g, g.libId ? monsters[g.libId] : undefined, before + 1, opts));
    seen.set(key, before + g.count);
  }
  return out;
}

/** Read the bits the builder shows from compendium data. Never invents numbers. */
export function monsterInfo(id: string, name: string, data: Record<string, unknown> | null): MonsterInfo {
  const m = (data ?? null) as MonsterData | null;
  const ac = m ? (typeof m.armor_class === "number" ? m.armor_class : (m.armor_class?.[0]?.value ?? null)) : null;
  return {
    id,
    name,
    cr: typeof m?.challenge_rating === "number" ? m.challenge_rating : null,
    xp: typeof m?.xp === "number" ? m.xp : null,
    hp: typeof m?.hit_points === "number" ? m.hit_points : null,
    ac,
    type: [m?.size, m?.type].filter(Boolean).join(" "),
    data: m && (m.hit_points != null || m.actions?.length) ? m : null,
  };
}

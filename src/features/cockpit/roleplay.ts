// NPC roleplay cards (F-05.08): what the DM needs to voice an NPC at the table.

export type Roleplay = {
  pronounce: string;
  role: string;
  want: string;
  voice: string;
  like: string;
  says: string[];
  pressure: string;
  /** hostile … allied, or "" when not set (T-05.08.02). */
  attitude: string;
  secret: string;
  /** Unrevealed secrets about this NPC (T-05.08.03). */
  knows: { id: string; name: string }[];
};

export const ATTITUDES = ["hostile", "wary", "neutral", "friendly", "allied"] as const;
export type Attitude = (typeof ATTITUDES)[number];

/** One step warmer (+1) or colder (-1). Unset counts as neutral. Stops at the ends. */
export function shiftAttitude(current: string, dir: 1 | -1): Attitude {
  const i = ATTITUDES.indexOf((current || "neutral") as Attitude);
  return ATTITUDES[Math.min(ATTITUDES.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))];
}

type Row = { id: string; name: string; type: string; status?: string | null; fields: unknown; entity_secrets?: unknown };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const dmFields = (r: Row) => {
  const s = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
  return obj(obj(obj(s).body).fields);
};

/** Roleplay data per NPC id. Only NPCs with something to show get an entry. */
export function buildRoleplay(npcs: Row[], secrets: Row[]): Record<string, Roleplay> {
  const knows = new Map<string, { id: string; name: string }[]>();
  for (const s of secrets) {
    if (s.type !== "secret" || s.status === "revealed") continue;
    const about = str(obj(s.fields).about);
    if (!about) continue;
    knows.set(about, [...(knows.get(about) ?? []), { id: s.id, name: s.name }]);
  }
  const out: Record<string, Roleplay> = {};
  for (const n of npcs) {
    if (n.type !== "npc") continue;
    const f = obj(n.fields);
    const dm = dmFields(n);
    const r: Roleplay = {
      pronounce: str(f.pronounce),
      role: str(f.role),
      want: str(f.want),
      voice: str(f.voice),
      like: str(f.like),
      says: str(dm.says)
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•\s]+/, "").trim())
        .filter(Boolean)
        .slice(0, 5),
      pressure: str(dm.pressure),
      attitude: ATTITUDES.includes(str(dm.attitude) as Attitude) ? str(dm.attitude) : "",
      secret: str(dm.secret),
      knows: knows.get(n.id) ?? [],
    };
    if (Object.values(r).some((v) => (Array.isArray(v) ? v.length : v))) out[n.id] = r;
  }
  return out;
}

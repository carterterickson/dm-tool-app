// Memory trainer (F-06.06): cards from entity fields, spaced with an SM-2-lite schedule.
// Pure, so it is unit-tested.
import { plainText } from "@/lib/markdown";
import type { ReviewRating } from "@/lib/supabase/types";

export type CardSource = {
  id: string;
  name: string;
  type: string;
  status: string;
  summary: string;
  /** Player-safe and DM-only template fields merged. */
  fields: Record<string, string>;
  /** Signed URL of the NPC's linked portrait, for the face-and-name drill (T-06.06.05). */
  portrait?: string;
};

export type Card = {
  entityId: string;
  key: string;
  type: string;
  name: string;
  question: string;
  answer: string;
  /** Face cards show this picture and keep the name hidden until the answer is revealed. */
  image?: string;
};

export type Schedule = {
  entity_id: string;
  card_key: string;
  ease: number;
  interval_days: number;
  reps: number;
  lapses: number;
  due_at: string;
  last_rating: ReviewRating | null;
};

const clip = (s: string, n = 280) => {
  const t = plainText(s).replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** Questions per entity, only where there is an answer to check against (T-06.06.01). */
export function generateCards(rows: CardSource[], names: Map<string, string> = new Map()): Card[] {
  const out: Card[] = [];
  const card = (r: CardSource, key: string, question: string, answer: string, image?: string) => {
    if (answer.trim()) out.push({ entityId: r.id, key, type: r.type, name: r.name, question, answer: clip(answer), ...(image ? { image } : {}) });
  };
  for (const r of rows) {
    const f = r.fields;
    switch (r.type) {
      case "npc":
        if (r.portrait) card(r, "face", "Who is this?", [r.name, r.summary].filter(Boolean).join(" · "), r.portrait);
        card(r, "who", `Who is ${r.name}?`, [r.summary, f.role && `Role: ${f.role}`].filter(Boolean).join(" · "));
        card(r, "want", `What does ${r.name} want right now?`, f.want ?? "");
        card(r, "voice", `How do you play ${r.name}? (voice, mannerism)`, [f.voice, f.like && `Plays like ${f.like}`].filter(Boolean).join(" · "));
        card(r, "secret", `What is ${r.name} hiding?`, f.secret ?? "");
        break;
      case "faction":
        card(r, "who", `What is ${r.name}?`, r.summary);
        card(r, "want", `What does ${r.name} want, and how do they get it?`, [f.goal, f.method && `Method: ${f.method}`].filter(Boolean).join(" · "));
        card(r, "plan", `What will ${r.name} do next if nobody stops them?`, f.plan ?? "");
        break;
      case "location":
        card(r, "who", `What is ${r.name} like?`, [r.summary, f.aspects].filter(Boolean).join(" · "));
        card(r, "hidden", `What's hidden at ${r.name}?`, f.hidden ?? "");
        break;
      case "item":
        card(r, "who", `What does ${r.name} do?`, [r.summary, f.does].filter(Boolean).join(" · "));
        break;
      case "secret":
        if (r.status === "revealed") break;
        {
          const about = f.about ? names.get(f.about) : undefined;
          const words = r.name.split(/\s+/);
          card(
            r,
            "secret",
            about ? `Name a secret about ${about} the players haven't learned.` : `Finish the secret: “${words.slice(0, Math.min(3, Math.max(1, words.length - 2))).join(" ")}…”`,
            `${r.name}${r.status === "hinted" ? " (hinted)" : ""}`,
          );
        }
        break;
      case "thread":
        if (["resolved", "dropped"].includes(r.status)) break;
        card(r, "stakes", `What happens if nobody acts on “${r.name}”?`, f.stakes ?? "");
        break;
      case "pc":
        card(r, "hook", `What's the next hook for ${r.name}${f.player ? ` (${f.player})` : ""}?`, f.hook ?? "");
        break;
    }
  }
  return out;
}

const DAY = 86_400_000;

/** SM-2-lite (T-06.06.03): "knew" grows the gap, "fuzzy" holds it, "forgot" resets it. */
export function rate(s: Pick<Schedule, "ease" | "interval_days" | "reps" | "lapses"> | null, rating: ReviewRating, now = new Date()) {
  const cur = s ?? { ease: 2.5, interval_days: 0, reps: 0, lapses: 0 };
  let { ease, interval_days, reps, lapses } = cur;
  if (rating === "knew") {
    reps += 1;
    interval_days = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(interval_days * ease * 10) / 10;
    ease = Math.min(3, ease + 0.1);
  } else if (rating === "fuzzy") {
    reps = Math.max(1, reps);
    interval_days = Math.max(1, Math.round(interval_days * 1.2 * 10) / 10);
    ease = Math.max(1.3, ease - 0.15);
  } else {
    reps = 0;
    lapses += 1;
    interval_days = 0;
    ease = Math.max(1.3, ease - 0.2);
  }
  // "Forgot" comes back in ten minutes, so it resurfaces in the same sitting or the next.
  const due = new Date(now.getTime() + (interval_days > 0 ? interval_days * DAY : 10 * 60_000));
  return { ease: Math.round(ease * 100) / 100, interval_days, reps, lapses, due_at: due.toISOString(), last_rating: rating };
}

export const cardKey = (c: { entityId: string; key: string }) => `${c.entityId}:${c.key}`;

/**
 * Today's quiz (T-06.06.02): due or new cards, entities linked to the next prep first,
 * then the most overdue, then new cards. About 10 cards ≈ 5 minutes.
 */
export function pickQuiz(cards: Card[], schedules: Schedule[], opts: { boost?: Set<string>; now?: Date; size?: number; newCap?: number } = {}) {
  const now = (opts.now ?? new Date()).getTime();
  const size = opts.size ?? 10;
  const newCap = opts.newCap ?? 6;
  const byKey = new Map(schedules.map((s) => [`${s.entity_id}:${s.card_key}`, s]));
  const boost = opts.boost ?? new Set<string>();
  const rows = cards.map((c) => {
    const s = byKey.get(cardKey(c));
    return { c, s, due: s ? new Date(s.due_at).getTime() : null, boosted: boost.has(c.entityId) };
  });
  const due = rows.filter((r) => r.due !== null && r.due <= now);
  const fresh = rows.filter((r) => r.due === null);
  const score = (r: (typeof rows)[number]) => (r.boosted ? 0 : 1);
  due.sort((a, b) => score(a) - score(b) || a.due! - b.due!);
  fresh.sort((a, b) => score(a) - score(b) || a.c.name.localeCompare(b.c.name) || a.c.key.localeCompare(b.c.key));
  const picked = [...due, ...fresh.slice(0, newCap)];
  picked.sort((a, b) => score(a) - score(b));
  return {
    cards: picked.slice(0, size).map((r) => ({ ...r.c, isNew: r.s === undefined, boosted: r.boosted })),
    dueCount: due.length,
    newCount: fresh.length,
    total: cards.length,
  };
}

/** World familiarity (T-06.06.06): share of cards last rated "knew". */
export function familiarity(cards: Card[], schedules: Schedule[]) {
  if (!cards.length) return 0;
  const keys = new Set(cards.map(cardKey));
  const knew = schedules.filter((s) => keys.has(`${s.entity_id}:${s.card_key}`) && s.last_rating === "knew").length;
  return Math.round((knew / cards.length) * 100);
}

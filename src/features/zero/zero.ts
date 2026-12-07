// Session zero (F-02.02): the campaign guide, safety tools, the world question deck,
// party bonds and backstory intake. Pure helpers; no new tables.

import { extractMentions } from "@/lib/markdown";

/** One campaign guide entry per campaign, shared with the party. */
export const GUIDE_TYPE = "campaign_guide";
export const ZERO_TAG = "session-zero";

export const DEFAULT_X_CARD =
  "Anyone can tap the X card (or say “X”) to skip what's happening, no reason needed. We rewind or fade to black and move on.";
export const DEFAULT_CHECK_INS = "Quick check-in at the break and after any heavy scene.";

/** World questions for players (T-02.02.03). Each answer becomes lore the player wrote. */
export const QUESTIONS: { q: string; topic: string }[] = [
  { q: "What god does your character distrust, and why?", topic: "Gods" },
  { q: "Which god's shrine does your family still keep, even if you don't?", topic: "Gods" },
  { q: "What do common folk swear by when they stub a toe?", topic: "Gods" },
  { q: "Name a place your character swore never to return to. What happened there?", topic: "Places" },
  { q: "What's the best tavern you've ever been thrown out of, and why?", topic: "Places" },
  { q: "What ruin can be seen from the road near where you grew up? What do locals say about it?", topic: "Places" },
  { q: "Where do people go when they want to disappear?", topic: "Places" },
  { q: "What's the local delicacy that outsiders can't stand?", topic: "Culture" },
  { q: "What song does everyone in your homeland know, and when do they sing it?", topic: "Culture" },
  { q: "What's considered terribly rude where you come from, but nowhere else?", topic: "Culture" },
  { q: "What holiday did you look forward to as a child? How is it celebrated?", topic: "Culture" },
  { q: "Who is the most famous person from your hometown, and what are they famous for?", topic: "People" },
  { q: "Who taught you to fight (or to run), and where are they now?", topic: "People" },
  { q: "Name a rival who'd be delighted to see you fail.", topic: "People" },
  { q: "Who owes you a favor, and how big is it?", topic: "People" },
  { q: "What war or disaster do grandparents still talk about?", topic: "History" },
  { q: "What lost kingdom do scholars argue about?", topic: "History" },
  { q: "What monster story do parents use to scare children into bed?", topic: "Monsters" },
  { q: "What creature have you seen up close that most people think is a myth?", topic: "Monsters" },
  { q: "What do people say happens to those who die without a proper burial?", topic: "Magic" },
  { q: "What everyday magic do people take for granted where you grew up?", topic: "Magic" },
  { q: "What kind of magic is feared or outlawed, and who enforces that?", topic: "Magic" },
  { q: "What guild, gang or order runs things in the nearest city?", topic: "Factions" },
  { q: "Which faction would pay well for something you know?", topic: "Factions" },
  { q: "What rumor about the starting town do you believe, even if no one else does?", topic: "Rumors" },
  { q: "What strange thing has been happening lately that nobody talks about?", topic: "Rumors" },
  { q: "What trade good is worth more than gold right now, and why?", topic: "Trade" },
  { q: "What do sailors (or caravan drivers) refuse to do, no matter what?", topic: "Trade" },
  { q: "What symbol do you scratch on a door to warn travelers?", topic: "Culture" },
  { q: "What's the one thing you'd save if your home caught fire?", topic: "People" },
  { q: "Which god is said to walk among mortals in disguise, and how would you know?", topic: "Gods" },
  { q: "What do priests in your homeland ask for in return for healing?", topic: "Gods" },
  { q: "What omen makes sailors or farmers stop work for the day?", topic: "Gods" },
  { q: "What forbidden place did you sneak into as a child?", topic: "Places" },
  { q: "Which bridge, gate or road is said to be cursed?", topic: "Places" },
  { q: "Where is the best market you've ever seen, and what can you buy there that you can't anywhere else?", topic: "Places" },
  { q: "What city do people from your home look down on, and why?", topic: "Places" },
  { q: "How do people where you grew up greet a stranger?", topic: "Culture" },
  { q: "What game do children play in the streets of your hometown?", topic: "Culture" },
  { q: "What is a proper gift to bring to a wedding, or a funeral?", topic: "Culture" },
  { q: "What saying did your grandmother repeat until you were sick of it?", topic: "Culture" },
  { q: "Who was your first love, and why didn't it last?", topic: "People" },
  { q: "Which hero of legend do you secretly think was a fraud?", topic: "People" },
  { q: "Who in the party do you trust least, and what would change your mind?", topic: "People" },
  { q: "What crime is your family quietly famous for?", topic: "History" },
  { q: "What treaty or truce is about to break?", topic: "History" },
  { q: "What monument was torn down in your lifetime, and who tore it down?", topic: "History" },
  { q: "What do people leave out at night to keep something away?", topic: "Monsters" },
  { q: "What beast is hunted for sport where you're from, and who hunts it?", topic: "Monsters" },
  { q: "What lives in the deep water, the deep woods or the deep mines?", topic: "Monsters" },
  { q: "Who is the most feared spellcaster in the region, and what did they do?", topic: "Magic" },
  { q: "What magic item does every family wish they had?", topic: "Magic" },
  { q: "What price do people say magic always takes?", topic: "Magic" },
  { q: "Which faction tried to recruit you, and why did you say no?", topic: "Factions" },
  { q: "What secret society does everyone know exists but nobody admits to joining?", topic: "Factions" },
  { q: "Who really controls the law in the nearest town?", topic: "Factions" },
  { q: "What did a fortune teller once tell you?", topic: "Rumors" },
  { q: "Which noble is rumored to be someone else entirely?", topic: "Rumors" },
  { q: "What coin, token or currency do you carry that isn't from around here?", topic: "Trade" },
  { q: "What smuggled good is easy to buy if you know the right person?", topic: "Trade" },
];

/** A question nobody has answered yet, or any question when they're all used. */
export function drawQuestion(used: string[], rng: () => number = Math.random, skip: string[] = []): string {
  const taken = new Set([...used, ...skip].map((q) => q.trim().toLowerCase()));
  const open = QUESTIONS.filter((x) => !taken.has(x.q.toLowerCase()));
  const pool = open.length ? open : QUESTIONS;
  return pool[Math.floor(rng() * pool.length) % pool.length].q;
}

/** "What god does your character distrust" → a short lore title from the answer, or the question. */
export function answerTitle(question: string, answer: string, pcName: string): string {
  const first = answer.split(/[.!?\n]/)[0].trim();
  if (first && first.length <= 60) return first;
  return `${pcName}: ${question.replace(/\?$/, "")}`.slice(0, 120);
}

export type Bond = { id: string; name: string; how: string };

/** Bonds field: one per line, "@[Mira](id) — grew up on the same street". */
export function parseBonds(text: string | undefined): Bond[] {
  return (text ?? "")
    .split("\n")
    .map((line) => {
      const m = extractMentions(line)[0];
      if (!m) return null;
      const how = line.slice(line.indexOf(")") + 1).replace(/^\s*[—–-]\s*/, "").trim();
      return { id: m.id, name: m.name, how };
    })
    .filter((b): b is Bond => !!b);
}

export const formatBonds = (bonds: Bond[]) => bonds.map((b) => `@[${b.name.replace(/[[\]]/g, "")}](${b.id})${b.how ? ` — ${b.how.replace(/\n/g, " ")}` : ""}`).join("\n");

/** Every PC should know at least one other PC (T-02.02.05). A bond counts for both sides. */
export function unbonded(pcs: { id: string; name: string; fields: Record<string, string> }[]): string[] {
  const linked = new Set<string>();
  for (const p of pcs)
    for (const b of parseBonds(p.fields.bonds)) {
      if (b.id === p.id || !pcs.some((x) => x.id === b.id)) continue;
      linked.add(p.id);
      linked.add(b.id);
    }
  return pcs.filter((p) => !linked.has(p.id)).map((p) => p.name);
}

/** Lines and veils, one per line, trimmed and without repeats. */
export const listLines = (text: string | undefined) => [...new Set((text ?? "").split("\n").map((l) => l.replace(/^[-*•]\s*/, "").trim()).filter(Boolean))];

/** Backstory intake fields (T-02.02.06), in the order the DM asks them. */
export const INTAKE = [
  { key: "goal_short", label: "Short-term goal", hint: "Something they could get in a session or two" },
  { key: "goal_mid", label: "Mid-term goal", hint: "A step toward what they want most" },
  { key: "goals", label: "Long-term goal", hint: "What they want most" },
  { key: "fears", label: "Fears and flaws", hint: "What could break them" },
  { key: "ties", label: "Ties", hint: "People and places they care about" },
  { key: "hooks", label: "Backstory hooks", hint: "One per line. Things you can bring back later", dm: true },
  { key: "dm_secrets", label: "Secrets", hint: "Only you see these", dm: true },
] as const;

export type IntakeKey = (typeof INTAKE)[number]["key"];

/** How much of the intake a PC has filled in, for the progress chip. */
export const intakeDone = (fields: Record<string, string>) => INTAKE.filter((f) => (fields[f.key] ?? "").trim()).length;

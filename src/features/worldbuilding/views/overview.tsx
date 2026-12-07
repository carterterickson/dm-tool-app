import Link from "next/link";
import { typeDef } from "@/features/lore/registry";
import { TypeBadge } from "@/features/lore/mention-textarea";
import type { WbRow } from "../ui";

const CARDS: { key: string; title: string; blurb: string; types: string[] }[] =
  [
    {
      key: "peoples",
      title: "Peoples",
      blurb: "Cultures, languages and a name generator that sounds like them.",
      types: ["culture", "language"],
    },
    {
      key: "pantheon",
      title: "Pantheon",
      blurb:
        "Gods with domains and rivalries, and the churches that serve them.",
      types: ["deity", "church"],
    },
    {
      key: "rules",
      title: "World rules",
      blurb:
        "Laws of the world (magic, gods, death, travel…), magic systems and house rules.",
      types: ["world_rule", "magic", "house_rule"],
    },
    {
      key: "economy",
      title: "Economy",
      blurb:
        "Coins, shops with prices, treasure tables and the party’s loot log.",
      types: ["shop", "treasure_table", "loot"],
    },
    {
      key: "tables",
      title: "Random tables",
      blurb: "Names, taverns, rumors and weather, plus your own. Tap to roll.",
      types: ["random_table"],
    },
    {
      key: "travel",
      title: "Travel and downtime",
      blurb: "Trips with days, weather and encounter checks. Downtime per character.",
      types: ["journey", "downtime"],
    },
    {
      key: "cosmos",
      title: "Cosmos",
      blurb: "Planes beyond the world and how they connect.",
      types: ["plane"],
    },
    {
      key: "sound",
      title: "Sound",
      blurb: "Music and ambience by mood, one tap at the table.",
      types: ["mood"],
    },
    {
      key: "calendar",
      title: "Calendar",
      blurb: "Months, moons and holidays; move the date as time passes.",
      types: ["calendar"],
    },
    {
      key: "timeline",
      title: "Timeline",
      blurb: "History and sessions on one line, by age.",
      types: ["event"],
    },
    {
      key: "health",
      title: "World health",
      blurb:
        "Thin entries the party will meet soon, loose ends and clashing facts.",
      types: ["contradiction"],
    },
    {
      key: "systems",
      title: "Game system",
      blurb: "5e or rules-light: stat blocks, rolls and encounter math.",
      types: ["setting"],
    },
  ];

/** Worldbuilding hub: one card per area with what's filled in so far. */
export function OverviewView({ base, rows }: { base: string; rows: WbRow[] }) {
  const count = (t: string) => rows.filter((r) => r.type === t).length;
  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((c) => (
          <li key={c.key}>
            <Link
              href={`${base}/${c.key}`}
              className="flex h-full flex-col gap-2 rounded-lg border border-border bg-surface p-4 transition hover:border-accent"
            >
              <span className="text-lg font-semibold">{c.title}</span>
              <span className="text-sm text-muted">{c.blurb}</span>
              <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-1 text-sm">
                {c.types.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1">
                    <TypeBadge type={t} />
                    <span className={count(t) ? "" : "text-muted"}>
                      {count(t)}{" "}
                      {count(t) === 1
                        ? typeDef(t).label.toLowerCase()
                        : typeDef(t).plural.toLowerCase()}
                    </span>
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={`${base.replace(/\/build$/, "")}/print`}
        className="flex flex-col gap-0.5 rounded-lg border border-border bg-surface px-4 py-3 hover:border-accent"
      >
        <span className="font-medium">Print table aids</span>
        <span className="text-sm text-muted">
          NPC name tents, initiative tents, item and spell cards
        </span>
      </Link>
    </div>
  );
}

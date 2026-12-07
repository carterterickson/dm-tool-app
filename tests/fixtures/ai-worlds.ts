// Three small test worlds, very unlike the Saltmarch sample, for the AI campaign brief tests
// and the prompt audit: a grim horror campaign, a cozy comedy, and a nearly empty new world.
import type { SourceEntity, SourceSession } from "@/features/ai/retrieve";

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
export function ent(type: string, name: string, summary = "", fields: Record<string, string> = {}, extra: Partial<SourceEntity> = {}): SourceEntity {
  return { id: id(), name, type, aliases: [], tags: [], summary, status: "active", fields, md: "", secret: "", dmFields: {}, visibility: "dm", ...extra };
}
const session = (number: number, title: string, recap: string): SourceSession => ({ id: id(), number, title, recap, in_world_date: "", play_date: null });

export const horror = {
  world: { name: "The Hollow Parish" },
  campaign: { name: "What the Bells Remember", summary: "Four strangers stranded in a fog-bound parish where the dead ring the church bells at night." },
  entities: [
    ent("setting", "World rules", "A drowned-farmland parish cut off by fog; 1790s technology, no magic anyone admits to.", { system: "dnd5e", tech: "Flintlocks are rare; lanterns, carts, church bells", laws: "Nobody leaves the house after the third bell. Never answer a knock you didn't expect." }),
    ent("campaign_guide", "Player guide", "Gothic horror: survive the parish, learn why the bells ring.", {
      tone: "Slow dread, quiet grief, very few jokes. Violence is sudden and costly.",
      genre: "A gothic horror where faith, guilt and grief are more dangerous than any monster.",
      features: "The fog moves against the wind\nBells ring with no one in the tower\nThe river runs backward on feast days",
      lines: "Harm to animals\nSexual violence",
      veils: "Torture\nSuicide",
    }),
    ent("culture", "Parish folk", "", { given_names: "Ansel, Bettany, Cuthbert, Dorcas, Eli, Hepzibah, Jonah, Mercy, Obadiah, Thankful", family_names: "Grue, Hollins, Marsh, Pennock, Wick", place_names: "Saltlow, Greywick, Mourn Ditch, the Tithe Barn" }),
    ent("lore", "The third bell", "After the third bell, the dead walk the lanes looking for whoever wronged them.", {}, { tags: ["truth"] }),
    ent("pc", "Sister Agathe", "Human cleric 2", { player: "Dana", goals: "Prove the parish can be saved without burning it", struggle: "She lost her faith the night her brother drowned", obstacle: "Reverend Pennock, who wants the parish burned", arc_question: "Will Agathe trust anything again?", enjoys: "story, talking", arc_stage: "rising action" }),
    ent("pc", "Tobias Marsh", "Human rogue 2", { player: "Ken", goals: "Find his missing daughter Mercy", fears: "That she is one of the dead", enjoys: "sneaking, combat", include: "Hand him a locked door or a lie to catch." }),
    ent("npc", "Reverend Obadiah Pennock", "The parish priest; calm, kind, and planning to burn the village with everyone in it.", { want: "To end the haunting the only way he believes works", voice: "Soft, never raises his voice, folds his hands" }),
    ent("faction", "The Bell-Ringers", "The dead who ring the bells.", { role: "in between", goal: "Make the living confess", goal_short_1: "Ring a name at midnight on Sunday", plan: "Take one villager who lied under oath" }),
    ent("thread", "Who rings the bells?", "Who rings the bells?", { stakes: "Another name rung, another villager taken" }, { status: "hot" }),
    ent("location", "St. Ebba's Church", "Half-flooded church at the parish's heart.", { aspects: "Pews standing in black water\nBell ropes wet with river weed\nCandles that won't stay lit" }),
  ],
  sessions: [session(2, "The empty cradle", "The party found Mercy's cradle in the church loft, still warm. Pennock lied about where he was that night. Tobias heard his daughter's voice in the bell tower and the bells rang three times.")],
};

export const cozy = {
  world: { name: "Teacup Kingdoms" },
  campaign: { name: "The Great Jam Heist", summary: "A crew of retired adventurers runs a tea shop, and someone keeps stealing the royal jam." },
  entities: [
    ent("setting", "World rules", "Tiny talking-animal kingdoms that fit in an old woman's garden.", { system: "rules-light", laws: "Everyone gets a nap after lunch. Dueling is with spoons only." }),
    ent("campaign_guide", "Player guide", "Cozy mystery comedy.", { tone: "Warm, silly and kind. Nobody dies; the worst fate is embarrassment.", genre: "A cozy mystery where kindness solves more cases than swords." }),
    ent("pc", "Bramble", "Hedgehog baker", { player: "Lu", goals: "Win the Royal Scone Fair", fears: "Being laughed at", enjoys: "talking, baking puns" }),
    ent("pc", "Sir Wigglesworth", "Retired worm knight", { player: "Max", goals: "One last heroic deed", enjoys: "combat, speeches" }),
    ent("npc", "Duchess Marmalade", "A pompous squirrel who runs the jam cellar.", { want: "To be invited to the Queen's picnic" }),
    ent("thread", "Who is stealing the royal jam?", "Who is stealing the royal jam?", {}, { status: "hot" }),
  ],
  sessions: [] as SourceSession[],
};

export const sparse = {
  world: { name: "Untitled world" },
  campaign: { name: "Untitled campaign", summary: "Sky pirates hunt a stolen star across floating islands." },
  entities: [ent("pc", "Kestrel", "Aarakocra ranger 1", { goals: "Get the star back to her clan" })],
  sessions: [] as SourceSession[],
};

export const empty = {
  world: { name: "New world" },
  campaign: { name: "Untitled campaign", summary: "" },
  entities: [] as SourceEntity[],
  sessions: [] as SourceSession[],
};

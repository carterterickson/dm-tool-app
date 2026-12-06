// Big random tables for the generators. Original text, free to use. Long on purpose: short
// lists repeated within 5-10 rolls, so these are joined with the lifeline tables and drawn
// with `fresh()` in generators.ts, which won't repeat a row until most of its list has come up.

export const MORE_ROLES = [
  "harbormaster", "lamplighter", "ferryman", "chandler", "glassblower", "tanner", "cooper", "wheelwright", "fishwife", "net mender",
  "scribe for hire", "notary", "moneylender", "pawnbroker", "fortune teller", "relic seller", "mapmaker's apprentice", "bell ringer",
  "night watchman", "jailer", "executioner", "bailiff", "tax assessor", "customs officer", "toll keeper", "shepherd", "beekeeper",
  "miller", "brewer", "vintner", "cheesemaker", "butcher", "baker's widow", "candlemaker", "ropewalker", "chimney sweep", "street urchin",
  "pickpocket", "card sharp", "pit fighter", "duelist for hire", "mercenary sergeant", "deserter", "veteran archer", "falconer",
  "kennel master", "stablehand", "horse trader", "caravan master", "river pilot", "lighthouse keeper", "smuggler's lookout",
  "shipwright", "sailmaker", "diver for wrecks", "pearl buyer", "jeweler", "goldsmith", "alchemist", "apothecary", "barber-surgeon",
  "bonesetter", "plague doctor", "hedge witch", "temple acolyte", "lay brother", "abbess", "hermit", "wandering friar", "cult recruiter",
  "exorcist", "grave robber", "mortician", "archivist", "tutor to a noble house", "court poet", "jester", "herald", "spymaster's runner",
  "ambassador's clerk", "disgraced knight", "minor baron", "landlord", "guild treasurer", "guildmaster", "dockside boss", "fence for stolen art",
] as const;

export const MORE_WANTS = [
  "to buy back the family farm", "a name for the person who killed their brother", "to leave town before the wedding", "the deed to an old mill",
  "a cure for the cough that won't go away", "forgiveness from a daughter who won't speak to them", "to win the harvest fair, just once",
  "proof the mayor is lying", "a letter delivered without the seal broken", "their stolen boat back", "to see the sea before they die",
  "a seat on the guild council", "someone to blame for the fire", "to marry above their station", "to sell a cursed ring to a stranger",
  "the safe return of a missing dog", "to get their apprentice out of jail", "money for a bribe, fast", "a new identity", "the map their father hid",
  "their old commander to admit the truth", "to finish the book they've been writing for years", "to hear their god speak again",
  "the party to look the other way tonight", "a buyer for a crate that hums", "to keep the temple doors open", "an heir, any heir",
  "revenge on the guild that ruined them", "to stop having the same dream", "the reward for a wanted poster they're on", "to be left alone",
  "their brother home from the war", "a doctor who won't ask questions", "to pay the ferryman what they owe", "the truth about their real parents",
  "an alibi for last Tuesday", "the last bottle of a wine nobody makes anymore", "to hide a runaway noble", "the key to the old vault",
  "safe passage through bandit country", "their name cleared before the trial", "a duel with someone who wronged them", "to be remembered",
  "to break a contract signed in blood", "a ship to the islands", "the old songs to be sung at their funeral", "a partner for one last job",
] as const;

export const MORE_QUIRKS = [
  "taps a ring against every table", "never sits with their back to a door", "names every animal they meet", "collects buttons",
  "speaks about themselves in the third person", "eats only bread and onions", "keeps losing their spectacles", "sniffs every cup first",
  "carries a chipped teacup everywhere", "finishes other people's sentences", "corrects everyone's grammar", "is always slightly damp",
  "knits while they talk", "hums sea shanties", "has a laugh like a goose", "rubs a lucky coin", "won't say a certain name aloud",
  "keeps a tally of favors in chalk on their sleeve", "wears a dead man's boots", "cracks their knuckles before answering",
  "salts everything twice", "talks to a portrait of their mother", "bows too low", "jumps at loud noises", "ends every sentence with 'see?'",
  "has an enormous moustache they're proud of", "always smells faintly of smoke", "can't stop yawning", "keeps a mouse in their pocket",
  "writes everything down in a tiny book", "flinches when touched", "quotes an old general", "insists on shaking hands twice",
  "stares at the party's weapons", "spits for luck", "speaks in a whisper, then shouts", "fidgets with a dagger",
] as const;

export const MORE_VOICES = [
  "slow drawl, long pauses", "clipped soldier's bark", "warm, grandmotherly", "nasal and fussy", "smooth as oil", "rasping from old smoke",
  "high and quick, like a bird", "deep and kind", "flat and bored", "squeaky when nervous", "lilting, like a song", "growled through teeth",
  "posh, every word polished", "thick with a mountain accent", "sailor's rough shout", "soft and careful, like a priest",
  "mumbles into their collar", "hoarse whisper", "booming laugh between words", "sing-song and sarcastic", "slurred, a bit drunk",
  "rapid-fire, no breath", "proper and stiff", "gentle lisp", "creaky with age", "cheerful and too loud", "wheedling", "cold and exact",
] as const;

export const MORE_SIGHTS = [
  "lanterns made from old bottles", "a floor of sea-worn planks", "nets hung from the rafters", "a cat asleep on the counter",
  "a wall of wanted posters", "a cracked bell hanging over the door", "rows of jars with handwritten labels", "a fire that burns green",
  "a stuffed bear in the corner", "maps pinned with knives", "a mural of a battle nobody remembers", "a shrine with fresh flowers",
  "chairs that don't match", "a bloodstain someone painted over", "a broken harp by the hearth", "ivy growing through the window",
] as const;

export const MORE_SMELLS = ["fish and woodsmoke", "wet stone", "cinnamon", "horse", "old paper", "spilled ale", "pine resin", "sulfur", "roses gone over", "rain on hot stones"] as const;

export const MORE_TAVERN_A = [
  "Prancing", "Silver", "Thirsty", "Golden", "Howling", "Jolly", "Hanged", "Painted", "Merry", "Tipsy", "Lucky", "Green", "One-Eyed",
  "Grinning", "Blind", "Sunken", "Brass", "Velvet", "Dancing", "Leaky", "Wise", "Starving", "Three-Legged", "Weeping",
] as const;
export const MORE_TAVERN_B = [
  "Pony", "Mermaid", "Pig", "Dragon", "Fiddler", "Bishop", "Hound", "Cask", "Boar", "Raven", "Bucket", "Oar", "Griffin", "Hen",
  "Harp", "Sailor", "Bell", "Duck", "Tankard", "Owl", "Wolf", "Lamb", "Mug", "Fox",
] as const;

export const PRIESTS = [
  "still meet in secret", "guard a sealed door", "answer only at night", "keep a list of names", "bury their dead standing up",
  "speak only in questions", "wear masks of river clay", "sing to the tide each dawn", "are all blind, by choice", "trade in favors, never coin",
  "ring a bell nobody else can hear", "are hunted by the crown", "feed the crows before themselves", "never cut their hair",
] as const;

export const OWNERS = [
  "the harbormaster", "a retired adventurer", "the local temple", "a family of smugglers", "an old widow", "the thieves' guild",
  "two feuding brothers", "a dwarf who never smiles", "a priest who drinks", "a noble's bastard", "a halfling matriarch", "the town council",
  "a former pirate", "an elf who claims to be three hundred", "a cheerful con artist", "a blind veteran", "a merchant prince's widow",
  "the miller's guild", "a gnome inventor", "a band of mercenaries", "a woman nobody has seen leave", "an orc chef", "the city watch, quietly",
] as const;

export const AIMS = [
  "control the river trade", "find a lost relic before anyone else", "put their own candidate on the throne", "drive out the new temple",
  "pay off an old debt to something below", "keep a dangerous secret buried", "corner the salt market", "bring back an exiled king",
  "burn the old charters", "free the slaves in the mines", "summon what sleeps under the hill", "own every bridge in the city",
  "take revenge on the noble houses", "map the ruins and sell the map", "keep magic out of the city", "steal the crown jewels",
  "start a war that profits them", "protect the forest from loggers", "wipe out a rival gang", "buy the city one debt at a time",
  "open a road to the underdark", "replace the guild masters with their own", "smuggle refugees past the border", "hunt down a traitor",
] as const;

export const POWERS = [
  "glows near the undead", "whispers the names of the dead", "is always cold to the touch", "points toward its maker",
  "cannot be stolen, only given", "remembers every hand that held it", "hums before a storm", "makes its owner unseen by dogs",
  "weeps salt water at dawn", "is heavier for liars", "opens any door once a day", "shows a stranger's face in its surface",
  "burns cold iron", "lets you breathe smoke", "grows warm near gold", "rings when someone means you harm", "never needs a whetstone",
  "turns blood into ink", "keeps a single flame alive forever", "answers one question each full moon", "smells of a summer that never was",
] as const;

export const SECRETS = [
  "is not who they claim to be", "has been paying off the watch for years", "knows where the missing heir is buried",
  "signed a pact they can't break", "is spying for a rival house", "started the fire that everyone blames on someone else",
  "is the masked thief everyone is hunting", "has a second family across the river", "owes their life to a dragon",
  "poisoned the old lord, slowly", "was born in the house that burned", "hides a fugitive in the cellar", "forged the will",
  "cannot read, and hides it", "worships something that isn't on any altar", "sold the town's plans to the bandits",
  "is dying and has told no one", "keeps a stolen god's relic under the floor", "was once a famous adventurer under another name",
  "let the monster in on purpose", "is the true heir and doesn't know it", "talks to the dead every night",
] as const;

export const PLACE_A = [
  "Raven", "Salt", "Thorn", "Ash", "Mist", "Stone", "Hollow", "Gull", "Iron", "Amber", "Black", "Elder", "Frost", "Willow", "Copper", "Duskwater",
  "Grey", "Bramble", "Oak", "Heron", "Wolf", "Mire", "Red", "Silver", "Briar", "Lark", "Cinder", "Moss", "Storm", "Fern", "Rook", "Tallow",
  "Marrow", "Kettle", "Hart", "Owl", "Crow", "Sedge", "Flint", "Bell",
] as const;
export const PLACE_B = [
  "moor", "ford", "hollow", "reach", "watch", "crag", "mere", "haven", "vale", "barrow", "march", "gate", "wick", "fell", "port", "stead",
  "brook", "bury", "combe", "dale", "field", "holm", "hythe", "ley", "mouth", "ness", "shaw", "thorpe", "wood", "worth",
] as const;
export const PLACE_C = [
  "The Drowned Steps", "Gallows Corner", "The Weeping Market", "Saint Ivo's Rest", "The Lantern Docks", "Old Tanner's Row", "The Split Oak",
  "Widow's Crossing", "The Salt Stair", "Hangman's Wharf", "The Sunken Garden", "Beggar's Bridge", "The Iron Yard", "Candle Alley",
] as const;

export const FACTION_A = [
  "Silent", "Gilded", "Crimson", "Salt", "Ashen", "Hollow", "Iron", "Last", "Pale", "Twelfth", "Black", "Lantern", "Grey", "Sunken", "Weeping",
  "Broken", "Velvet", "Burning", "Hidden", "Ninth", "Thorned", "Copper", "Laughing", "Drowned", "Silver", "Midnight", "Starving", "Red",
] as const;
export const FACTION_B = [
  "Knives", "Hand", "Circle", "Company", "Brotherhood", "Lanterns", "Oath", "Wardens", "Syndicate", "Choir", "Fang", "Ledger", "Crown",
  "Sisterhood", "Court", "Guild", "Order", "Rats", "Masks", "Keys", "Hounds", "Candles", "Chain", "Tide", "Veil", "Pact", "Banner",
] as const;

export const ITEM_A = [
  "Whispering", "Frostbitten", "Ember", "Hollow", "Saint's", "Drowned", "Moonlit", "Thief's", "Gravecaller's", "Wayfinder's", "Bleeding",
  "Starforged", "Widow's", "Glass", "Sunken", "Thunderstruck", "Mourning", "Laughing", "Ashen", "Oathbound", "Wandering", "Silent",
  "Copper", "Dreaming", "Hungry", "Pilgrim's", "Shattered", "Stormcaller's", "Tidebound", "Velvet",
] as const;
export const ITEM_B = [
  "Blade", "Lantern", "Ring", "Cloak", "Compass", "Mask", "Key", "Bell", "Crown", "Dagger", "Quill", "Locket", "Staff", "Gauntlet",
  "Mirror", "Horn", "Spear", "Boots", "Circlet", "Coin", "Hourglass", "Chalice", "Shield", "Bow", "Amulet", "Flute", "Brooch", "Axe",
] as const;

export const DEITY_A = [
  "the Veiled", "the Unsleeping", "the Drowned King", "Mother of Ash", "the Lantern-Bearer", "the Hollow Star", "the Weeping Smith",
  "the Green Lady", "the Last Tide", "the Patient Wolf", "the Thousand-Eyed", "the Quiet Bell", "the Harvest Crone", "the Iron Saint",
  "the Laughing Thief", "the Pale Shepherd", "the Burning Bride", "the Keeper of Doors", "the Salt Mother", "the Nameless Judge",
] as const;

export const EVENT = [
  "Ambush", "Bargain", "Fire", "Duel", "Funeral", "Heist", "Chase", "Reckoning", "Wedding", "Storm", "Trial", "Masquerade", "Riot",
  "Siege", "Feast", "Hunt", "Ritual", "Escape", "Auction", "Parley", "Flood", "Coronation", "Betrayal", "Rescue", "Execution", "Race",
] as const;
export const AT = [
  "the Old Mill", "the Salt Road", "the Sunken Chapel", "Gull's Crossing", "the Night Market", "the Crooked Bridge", "the Harbor",
  "the Lord's Table", "Blackwater Ford", "the Ruined Tower", "the Gallows Hill", "the Abbey Gate", "the Long Barrow", "the Copper Mine",
  "the Drowned Village", "the Toll House", "the Hunting Lodge", "Midsummer Fair", "the Wizard's Folly", "the Border Fort",
] as const;

export const PRESSURE = [
  "Lies, badly", "Bargains for time", "Runs for the door", "Calls the guard", "Goes very quiet", "Turns on a friend", "Pulls a knife",
  "Offers a bribe", "Tells the truth, all of it", "Bursts into tears", "Laughs it off", "Threatens to tell everyone", "Begs",
  "Changes the subject to the weather", "Gets loud and angry", "Pretends to faint", "Prays aloud", "Throws something and hides",
  "Calls in a debt", "Names someone else to blame", "Demands to see their lawyer", "Goes cold and polite",
] as const;

export const ARCHETYPES = [
  "A tired old soldier", "A cheerful con artist", "A grumpy mentor", "A nervous clerk", "A pious zealot", "A charming rogue",
  "A gossiping neighbor", "A cold aristocrat", "A loyal hound of a bodyguard", "A mad inventor", "A kindly grandparent with an edge",
  "A bored teenager", "A broken hero", "A smiling villain", "A know-it-all scholar", "A swaggering captain", "A frightened witness",
  "A proud craftsman", "A scheming courtier", "A gentle giant", "A street-smart kid", "A weary priest", "A greedy merchant",
] as const;

/** Prep NPC cards: what they want, in their own words. */
export const WANT_LINES = [
  "I just want my boat back. That's all.", "Find who did this and I'll pay double.", "Get me out of this town before the bell rings.",
  "I need that letter. Nobody else can read it.", "Keep the guild off my back for one more week.", "Tell me my son is alive.",
  "I want the mayor to say it to my face.", "Buy what I'm selling, and don't ask what it is.", "I need a name. Just a name.",
  "Help me finish what my father started.", "I want to be left alone. Is that so much to ask?", "I need someone I can trust. Is that you?",
  "Bring the relic back to the temple, and the gods will remember you.", "I want what I'm owed. Every copper.", "Make it look like an accident.",
  "Get my apprentice out of that jail.", "Swear you'll protect my family.", "I want to see the sea once more.", "Stop the wedding. Please.",
  "Find the map. I'll tell you why after.", "I need a ship, and I need it tonight.", "Clear my name before the trial.",
] as const;

export const YES_IF = [
  "you pay in gold, up front", "you swear on something you love", "you help with their problem first", "you flatter them",
  "you bring proof", "a friend of theirs vouches for you", "it hurts the guild", "you show respect to their god", "nobody finds out",
  "you share the reward", "you know their old password", "you treat their apprentice kindly", "you look like you can win",
  "you make them laugh", "you remind them of their sister", "it gets them out of town",
] as const;

export const NO_IF = [
  "you threaten them", "you mention their brother", "you're seen with the watch", "you lie and they catch it", "you insult their craft",
  "the price is too low", "you bring an elf", "you hurt an animal", "it puts their family at risk", "you rush them",
  "you're wearing the duke's colors", "you ask about the scar", "they think you're working for the guild", "you won't drink with them",
] as const;

/** Replies to what players often do, with {want} filled from the card. */
export const REPLY_TEMPLATES = [
  "If they threaten: \"Go on, then. See who answers when I scream.\"",
  "If they offer coin: \"Coin's nice. What I need is {want}.\"",
  "If they ask who else knows: \"Nobody who's still talking.\"",
  "If they lie: \"You blink when you lie, friend.\"",
  "If they ask for help: \"Help? Help me first.\"",
  "If they flatter: \"Save it. What do you actually want?\"",
  "If they mention the guild: \"Keep your voice down.\"",
  "If they walk away: \"Wait. Wait. Fine, I'll tell you.\"",
  "If they ask about the past: \"That was another life.\"",
  "If they offer a deal: \"A deal means we both bleed a little. You first.\"",
] as const;

export const OPENING_TEMPLATES = [
  "\"You're not from here. Good. I need someone who isn't.\"",
  "\"Shut the door. Did anyone follow you?\"",
  "\"Ah, the famous heroes. You're shorter than the songs.\"",
  "\"If you're buying, sit. If you're asking questions, stand.\"",
  "\"Thank the gods. I was starting to think nobody would come.\"",
  "\"Before you say anything: I didn't do it.\"",
  "\"You look like trouble. I could use some trouble.\"",
  "\"I know why you're here. Everyone does.\"",
] as const;

export const BIG_MOMENT_TEMPLATES = [
  "\"I lied to you. All of it. But not about {want}.\"",
  "\"You want the truth? Then hear it, and never come back.\"",
  "\"I'd do it again. Every single time.\"",
  "\"Go. Leave me. This was always going to end here.\"",
  "\"It was never about the money. It was about {want}.\"",
  "\"Swear it. Swear you'll finish what I couldn't.\"",
] as const;

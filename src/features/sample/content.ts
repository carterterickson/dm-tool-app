// The sample world: "The Saltmarch", a small coastal setting with one campaign three sessions in.
// Pure data. `@{ref}` in text becomes an @-mention, `@{lib:ref}` a Library mention, and a link
// field's value is the ref of the entity it points to. build.ts turns this into database rows.

import { SAMPLE_SCENES } from "./scenes";

export type SampleEntity = {
  ref: string;
  type: string;
  name: string;
  summary?: string;
  status?: string;
  tags?: string[];
  aliases?: string[];
  parent?: string;
  /** Player-safe notes (Markdown). */
  md?: string;
  /** DM-only notes. */
  dm?: string;
  /** Template field values; DM-only fields go to the secrets row on their own. */
  fields?: Record<string, string>;
  /** Picture in art/, linked as the entity's portrait. */
  art?: string;
  /** Shown in the player wiki for the sample campaign. */
  party?: boolean;
};

export const WORLD_NAME = "Sample: The Saltmarch";
export const CAMPAIGN_NAME = "Lanterns over Brinehold";
export const CAMPAIGN_SUMMARY =
  "Someone is putting out the lighthouse, and ships keep breaking on the rocks below Brinehold.";

export const ENTITIES: SampleEntity[] = [
  // ── World rules, calendar and cosmos ───────────────────────────────────────────────────
  {
    ref: "setting", type: "setting", name: "Saltmarch world rules", summary: "Low magic, foggy coast, sails and crossbows.",
    fields: {
      system: "dnd5e", tech: "Sails, crossbows and lanterns. No gunpowder.", travel: "24 miles a day on foot, 40 by horse, 48 by ship",
      currency: "cp = 1\nsp = 10\ngp = 100\nlantern mark = 500",
      laws: "Never put out a lighthouse lamp.\nSalvage from a wreck belongs to the governor.\nGuests who share salt are safe for one night.",
    },
  },
  {
    ref: "calendar", type: "calendar", name: "Marchfolk calendar", summary: "The tide-count calendar used along the coast.",
    fields: {
      today: "14 Greywater 1203",
      months: "Thawmonth 30\nSeedtide 30\nHightide 31\nGreywater 30\nEmberfall 30\nDeepfrost 31",
      weekdays: "Moonday, Netday, Tideday, Saltday, Lampday, Restday",
      moons: "The Lantern 28\nThe Drowned Eye 41 offset 9",
      seasons: "Spring = Thawmonth 1\nSummer = Hightide 1\nAutumn = Greywater 1\nWinter = Deepfrost 1",
      holidays: "Lamp Night = Greywater 21\nMidwinter = Deepfrost 15",
      eras: "Age of Salt = 0-900\nThe Fog Years = 900-1150\nThe Governance = 1150-",
    },
  },
  {
    ref: "plane-deep", type: "plane", name: "The Drowned Deep", summary: "A cold, lightless sea under every sea, where drowned souls wait.",
    status: "reachable",
    fields: {
      kind: "outer", traits: "No light but what you bring. Time runs slow. Voices carry for miles.",
      connections: "@{place-chapel} through the flooded font", ruler: "deity-velura",
      secret: "The Deep is shrinking. Every lamp lit on the coast pushes it back a little.",
    },
  },
  {
    ref: "deity-velura", type: "deity", name: "Velura, the Drowned Lantern", summary: "Goddess of lighthouses, lost sailors and second chances.",
    status: "worshipped", art: "deity-velura", party: true, tags: ["faith"],
    md: "Fishers tie a blue thread to their mast for Velura. Her priests keep the lamps lit on @{place-lanternrock}.",
    fields: {
      domains: "Light, Tempest, Grave", symbol: "A lantern under a wave", temper: "Patient, but cold when crossed",
      dogma: "Keep a light burning for those still at sea.\nNever take from the drowned.", holy_days: "Lamp Night (Greywater 21)",
      wants: "Her lamps lit again", plane: "plane-deep",
      truth: "Velura was a mortal lighthouse keeper who walked into the sea to find her lost son. She is still looking.",
    },
  },
  {
    ref: "magic", type: "magic", name: "Tidecraft", summary: "Weather magic paid for in memories.", status: "rare",
    fields: {
      hardness: "3 balanced", source: "The pull of the moons on the sea", costs: "Each working takes a memory of the sea. Old tidecrafters forget their own names.",
      who: "Anyone born during a storm", forbidden: "Calling a storm on a ship with crew aboard.", commoners: "Useful, but never trust one at a funeral.",
      truth: "The memories don't vanish. They sink to @{plane-deep}, and something down there is collecting them.",
    },
  },
  {
    ref: "house-rule", type: "house_rule", name: "Flanking gives +2, not advantage", summary: "Flanking gives +2 to hit instead of advantage.",
    status: "active", fields: { topic: "combat", detail: "Two allies on opposite sides of a foe each get +2 to attack rolls against it.", quick: "yes" },
  },
  {
    ref: "house-rule-2", type: "house_rule", name: "Potions as a bonus action", summary: "Drinking a potion yourself is a bonus action.",
    status: "trial", fields: { topic: "combat", detail: "Feeding one to someone else still takes your action.", quick: "yes" },
  },

  // World rules (Worldbuilding → World rules): three confirmed, one AI-style draft to confirm.
  {
    ref: "rule-magic", type: "world_rule", name: "Tidecraft always costs a memory of the sea", summary: "Tidecraft always costs a memory of the sea.", status: "confirmed",
    fields: { topic: "magic", exceptions: "None known. Old tidecrafters forget their own names.", based_on: "@{magic}" },
  },
  {
    ref: "rule-death", type: "world_rule", name: "The drowned can't be raised, only reached", summary: "The drowned go to the Drowned Deep. They can't be raised, only reached.", status: "confirmed",
    fields: { topic: "death", based_on: "@{plane-deep}, @{deity-velura}" },
  },
  {
    ref: "rule-tech", type: "world_rule", name: "No gunpowder on the coast", summary: "Sails, crossbows and lanterns. No gunpowder anywhere on the coast.", status: "confirmed",
    fields: { topic: "tech", based_on: "@{setting}" },
  },
  {
    ref: "rule-gods", type: "world_rule", name: "Velura answers the lost at sea", summary: "Velura answers lighthouse keepers and sailors lost at sea, never the greedy.", status: "draft",
    tags: ["ai-draft"], fields: { topic: "gods", based_on: "@{deity-velura}" },
  },

  // ── Peoples, faith, language ──────────────────────────────────────────────────────────
  {
    ref: "culture", type: "culture", name: "Marchfolk", summary: "Stubborn fisher-folk of the Saltmarch coast.", status: "thriving", party: true,
    fields: {
      values: "Thrift, salt, keeping your word", customs: "Greet by touching your forehead to theirs.\nNever refuse salt at a table.",
      look: "Oilskins dyed blue, braided hair with shells, smoked eel and black bread.", taboos: "Whistling at sea. Saying a drowned person's name before Lamp Night.",
      gameable: "Share salt with a Marchfolk host and they must shelter you for one night.",
      given_names: "Mara, Pell, Orrin, Ilse, Tamsin, Wren, Garrow, Hesk, Nell, Sorrel, Bram, Odette",
      family_names: "Vey, Galt, Thorne, Reed, Talloway, Ashby, Merrow, Coldwater",
      place_names: "Brinehold, Gullstone, Saltwick, Merrowfen, Lanternrock, Coldwater Reach",
      language: "language",
    },
  },
  {
    ref: "language", type: "language", name: "Old Brine", summary: "A clipped sailors' tongue full of hard consonants.", status: "living",
    fields: {
      script: "Knotted cords", speakers: "Older Marchfolk and every ship's crew",
      phrases: "Salt and light = hello, friend\nThe lamp is out = something is wrong\nGive it to the sea = forget about it",
      glossary: "brin = salt\nveyl = lamp\nmorrow = deep water\nskeg = liar",
    },
  },
  {
    ref: "church", type: "church", name: "Order of the Drowned Lantern", summary: "The priests who keep the coast's lighthouses lit.",
    status: "active", party: true,
    fields: {
      deity: "deity-velura", ranks: "Lamp-Mother\nKeeper\nWick\nNovice", seat: "place-lanternrock", goal: "A lit lamp on every headland",
      rot: "The Lamp-Mother sold the oil budget to @{npc-aldric} for three years running.",
    },
  },

  // ── Places ────────────────────────────────────────────────────────────────────────────
  {
    ref: "region", type: "location", name: "The Saltmarch", summary: "Fog, reeds and black rock where the river meets the sea.",
    status: "intact", party: true, tags: ["region"],
    md: "A long coast of salt marsh and cliffs. The only safe harbor is @{place-brinehold}.",
    fields: { aspects: "Fog that tastes of salt\nReed beds that whisper in the wind\nWrecks on every sandbar", who: "Marchfolk fishers, smugglers, the governor's men", culture: "culture", hidden: "Old drowned chapels under the marsh, one for each lost village." },
  },
  {
    ref: "place-brinehold", type: "location", name: "Brinehold", summary: "A crooked harbor town that smells of tar and smoked eel.",
    status: "intact", parent: "region", art: "place-brinehold", party: true, tags: ["town"],
    md: "Brinehold climbs a cliff above its harbor. Lantern-light from @{place-lanternrock} sweeps the roofs every minute.\n\n- Market on Saltday\n- The governor lives up at @{place-manor}",
    fields: { aspects: "Gulls fighting over fish heads\nStairs instead of streets\nBells on every boat", who: "@{npc-mara}, @{npc-pell}, @{npc-nix}", culture: "culture", hidden: "Tunnels from the harbor to the manor cellars, used by the wreckers." },
  },
  {
    ref: "place-tavern", type: "location", name: "The Gull & Anchor", summary: "Low-beamed dockside tavern; best chowder on the coast.",
    status: "intact", parent: "place-brinehold", art: "place-tavern", party: true, tags: ["tavern"],
    fields: { aspects: "A ship's figurehead over the bar\nFloor sticky with spilled ale\nA shanty that never quite ends", who: "@{npc-orrin} drinks here most nights", hidden: "A loose board under the third booth hides Orrin's ledger." },
  },
  {
    ref: "place-lanternrock", type: "location", name: "Lanternrock Lighthouse", summary: "The great light on the rock, dark three nights out of seven.",
    status: "intact", parent: "region", art: "place-lanternrock", party: true, tags: ["lighthouse"],
    fields: { aspects: "Wind that screams through the stair\nOil-black walls\nThe lamp hums when it's lit", who: "@{npc-ilse} and two novices", hidden: "Someone cut a second, hidden valve that drains the lamp oil." },
  },
  {
    // Related to the lighthouse, not a duplicate (Possible duplicates practice, review #105).
    ref: "place-lanternrock-isle", type: "location", name: "Lanternrock", summary: "The bare rock island the lighthouse stands on. Seals at low tide.",
    status: "intact", parent: "region", tags: ["island"],
    fields: { aspects: "Slick black stone\nSeals barking below\nOne landing, reachable at low tide" },
  },
  {
    ref: "place-chapel", type: "location", name: "The Sunken Chapel", summary: "A drowned chapel in the marsh, half underwater at high tide.",
    status: "ruined", parent: "region", art: "place-chapel", tags: ["dungeon"],
    fields: { aspects: "Green light through the water\nPews rotting in the shallows\nA bell that rings on its own", who: "Brine ghouls", hidden: "The Lantern of the Drowned rests under the altar." },
  },
  {
    ref: "place-manor", type: "location", name: "Fenmoor Manor", summary: "The governor's cliff-top house, warm and bright when the town is dark.",
    status: "intact", parent: "place-brinehold", art: "place-manor", party: true,
    fields: { aspects: "Too many lit windows\nImported glass\nGuards in sea-green livery", who: "@{npc-aldric}", hidden: "The cellar is full of salvage from wrecked ships." },
  },

  // ── NPCs ──────────────────────────────────────────────────────────────────────────────
  {
    ref: "npc-mara", type: "npc", name: "Mara Vey", summary: "Brinehold's harbormaster. Tired, sharp, honest.",
    status: "alive", art: "npc-mara", party: true, tags: ["brinehold", "ally"], aliases: ["the Harbormaster"],
    md: "Runs the harbor from a shack on the long pier. Lost her brother in the wreck of the *Gannet*.",
    dm: "Will help the party openly once they prove the wrecks are deliberate.",
    fields: {
      role: "Harbormaster", pronounce: "MAH-rah VAY", want: "Find out who wrecked the Gannet", voice: "Low and quick; never sits down", like: "A tired sheriff in a western",
      member_of: "faction-guild", rank: "Dockmaster", relations: "@{npc-pell} — old friend\n@{npc-aldric} — answers to him, hates it", culture: "culture",
      agenda: "yes", next_moves: "Asks the party to watch the light on Lampday\nSends a letter to the capital about the wrecks", whereabouts: "place-brinehold", mood: "desperate",
      says: "\"Every ship that breaks is a family that doesn't eat.\"\n\"I don't need heroes. I need proof.\"\n\"The light was out again. Third time this month.\"",
      pressure: "Bargains, then calls the watch", attitude: "friendly", attitude_log: "neutral → friendly (session 2, the party saved the dock crew)",
      secret: "She took a bribe once, years ago, to look away from Orrin's cargo. She'd do anything to keep it quiet.",
    },
  },
  {
    ref: "npc-orrin", type: "npc", name: "Captain Orrin Galt", summary: "Smuggler captain with a soft spot for lost causes.",
    status: "alive", art: "npc-orrin", party: true, tags: ["smuggler"], aliases: ["Orrin Galt", "Orrin"],
    md: "Captain of the *Sly Heron*. Drinks at @{place-tavern} and always pays in foreign coin.",
    fields: {
      role: "Smuggler", pronounce: "OR-in GALT", want: "One last big job, then retire south", voice: "Drawls; calls everyone 'friend'", like: "Han Solo with a hangover",
      pc_link: "pc-wren", member_of: "faction-guild", relations: "@{pc-wren} — owes her a favor\n@{npc-mara} — old debt", culture: "culture",
      agenda: "yes", next_moves: "Sails to @{place-chapel} at low tide\nOffers the party a cut of the salvage", whereabouts: "place-tavern", mood: "scheming",
      says: "\"Friend, everything's for sale. Even me, on a slow night.\"\n\"I don't wreck ships. Wrecks are bad for business.\"\n\"Low tide's in an hour. Coming?\"",
      pressure: "Runs for his ship", attitude: "wary", secret: "He has seen the wreckers' lights and knows they come from the manor.",
    },
  },
  {
    ref: "npc-ilse", type: "npc", name: "Sister Ilse Thorne", summary: "Keeper of Lanternrock, devout and frightened.",
    status: "alive", art: "npc-ilse", party: true, tags: ["faith"],
    // Review #552: a full look, so a picture or 3D request has her own details to pull.
    md: "**Look.** A thin human woman in her late fifties, a head shorter than most, with a stoop from forty years of lighthouse stairs. Weathered, wind-burned face, deep lines around grey-green eyes that never stop moving. Iron-grey hair cut short under a white linen coif.\n\n**Clothes.** A faded sea-blue habit of the Keepers of Velura, patched at the elbows and stained black with lamp oil at the hem. A heavy oilskin cloak over it on watch nights. Wooden clogs.\n\n**Gear.** A small brass hand-lantern on a chain at her belt, always lit; it throws a warm amber light up under her chin. A ring of iron keys, a wick-trimmer and a rag black with oil tucked in her belt.\n\n**Marks.** Burn scars across the backs of both hands from the great lamp. A silver Velura pendant, a lantern inside a wave, that she grips when she's afraid.",
    fields: {
      role: "Lighthouse keeper", want: "Keep the lamp lit until help comes", voice: "Whispers, then too loud", member_of: "church", rank: "Keeper",
      relations: "@{pc-tamsin} — taught her the Lamp Prayers", says: "\"The lamp doesn't go out on its own.\"\n\"Velura sees every ship.\"\n\"Please, stay until dawn.\"",
      pressure: "Prays, then tells the truth", attitude: "allied", whereabouts: "place-lanternrock", mood: "afraid",
      secret: "She found the hidden valve and told no one: the Lamp-Mother ordered her silence.",
    },
  },
  {
    ref: "npc-pell", type: "npc", name: "Old Pell", summary: "Fishmonger and the town's best source of rumors.",
    status: "alive", art: "npc-pell", party: true,
    md: "Sells eels from a barrow at the foot of the long pier. Swears he saw Orrin Galt rowing out toward Lanternrock Lighthouse at midnight, the night before the last wreck. Says Mara Vey didn't believe him.",
    fields: { role: "Fishmonger", want: "Sell the party eels", voice: "Shouts everything; laughs at his own jokes", like: "Every grandpa at a fish market", says: "\"Eels! Fresh this morning! Mostly!\"\n\"I hear things, you know.\"\n\"Ask me again with silver.\"", pressure: "Lies, badly", attitude: "neutral" },
  },
  // Possible duplicates practice (review #105): Pell is a quick note that should merge into Old Pell;
  // Mara the barmaid is a different person from Mara Vey.
  {
    ref: "npc-pell-note", type: "npc", name: "Pell", summary: "Eel seller on the long pier. Knows gossip.",
    status: "alive", md: "Quick note from session 1, before he had a page: sells eels at the pier, heard something about Orrin.",
    fields: { role: "Fishmonger" },
  },
  {
    ref: "npc-mara-barmaid", type: "npc", name: "Mara", summary: "Barmaid at the Gull & Anchor. No relation to the harbormaster.",
    status: "alive", fields: { role: "Barmaid", voice: "Dry, never in a hurry", says: "\"Pay first. Stories after.\"" },
  },
  {
    ref: "npc-aldric", type: "npc", name: "Lord Aldric Fenmoor", summary: "Governor of Brinehold. Charming, generous, and rich from nowhere.",
    status: "alive", art: "npc-aldric", party: true, tags: ["villain", "noble"],
    md: "Paid for the new market roof. Everyone in town owes him something.",
    dm: "The mind behind the wreckers. He drains the lighthouse oil and lures ships onto the rocks, then claims the salvage by law.",
    fields: {
      role: "Governor", pronounce: "AL-drik FEN-moor", want: "Buy a seat on the Crown Council", voice: "Warm, slow, never raises his voice", like: "A smiling mob boss",
      member_of: "faction-fenmoor", rank: "Head of house", relations: "@{npc-corva} wife\n@{npc-edric} son\n@{npc-bastian} father", agenda: "yes", next_moves: "Bribes the Lamp-Mother again\nSends thugs after whoever asks about the valve\nArranges the next wreck on Lamp Night", whereabouts: "place-manor", mood: "calm",
      says: "\"Brinehold has never been safer.\"\n\"How can I help you, friends?\"\n\"Accidents happen at sea.\"", pressure: "Calls the guard, then offers a bribe", attitude: "wary",
      secret: "He keeps the wreck ledger in his study, written in Old Brine.",
    },
  },
  {
    ref: "npc-corva", type: "npc", name: "Lady Corva Fenmoor", summary: "The governor's wife. Collects glass and grudges.", status: "alive", party: true, tags: ["noble"],
    fields: { role: "Lady of the manor", want: "A house in the capital", relations: "@{npc-aldric} husband\n@{npc-edric} son\n@{npc-lisette} sister", attitude: "neutral", secret: "She suspects the wrecks and keeps a list of every ship." },
  },
  {
    ref: "npc-edric", type: "npc", name: "Edric Fenmoor", summary: "The governor's son, nineteen, ashamed of his father.", status: "alive", party: true, tags: ["noble"],
    fields: { role: "Heir", want: "To leave Brinehold on any ship", relations: "@{npc-aldric} father\n@{npc-corva} mother", attitude: "friendly", secret: "He was the figure in green at the valve. His father made him do it." },
  },
  {
    ref: "npc-bastian", type: "npc", name: "Old Lord Bastian Fenmoor", summary: "The late governor, who passed the salvage law.", status: "dead", tags: ["noble", "history"],
    fields: { role: "Former governor", relations: "@{npc-aldric} son" },
  },
  {
    ref: "npc-lisette", type: "npc", name: "Lisette Coldwater", summary: "Corva's younger sister, a ship's purser.", status: "missing", tags: ["noble"],
    fields: { role: "Purser on the Gannet", relations: "@{npc-corva} sister" },
  },
  {
    ref: "npc-nix", type: "npc", name: "Nix Quillfeather", summary: "Gnome tinker who sells odd gear from a boat-shop.",
    status: "alive", art: "npc-nix", party: true, tags: ["shop"],
    fields: { role: "Tinker and shopkeeper", want: "A real lighthouse lens to study", voice: "Fast, curious, finishes your sentences", says: "\"Ooh, what's that? Can I take it apart?\"\n\"Fifty gold. Forty for heroes.\"\n\"I can fix it. Probably.\"", pressure: "Hides in the bilge", attitude: "friendly" },
  },

  // ── Factions ──────────────────────────────────────────────────────────────────────────
  {
    ref: "faction-guild", type: "faction", name: "The Tide Guild", summary: "Dockworkers and captains who keep Brinehold's harbor running.",
    status: "active", party: true,
    fields: {
      archetype: "labor", role: "ally", goal: "Safe waters and fair salvage law", goal_mid: "Get the salvage law repealed",
      goal_short_1: "Prove the wrecks were deliberate", goal_short_2: "Win the harbor watch to their side", area: "@{place-brinehold} harbor", expand: "The salvage court",
      ideology: "The sea belongs to the people who work it. Nobody should profit from a drowning.", method: "Strikes, favors, and knowing every boat", resources: "Boats, crews, the harbor itself", leader: "npc-mara",
      plan: "Strike on Lamp Night unless the governor answers for the wrecks.", power: "2", wealth: "2", cunning: "3", reach: "3", attitude: "friendly",
      rivals: "@{faction-fenmoor}", allies: "@{church}", assets: "The long pier\nThe Sly Heron\nThe harbor bell", progress: "2/6",
    },
  },
  {
    ref: "faction-fenmoor", type: "faction", name: "House Fenmoor", summary: "The governor's family and their sea-green guards.",
    status: "active", party: true, tags: ["villain"],
    fields: {
      archetype: "government", role: "antagonist", goal: "Wealth and a seat at court", goal_mid: "Own every salvage claim on the coast",
      goal_short_1: "Wreck the Merrow's Pride on Lamp Night", goal_short_2: "Break the Tide Guild's strike", area: "@{place-manor} and the harbor watch", expand: "The Tide Guild's piers",
      ideology: "Order is bought, and House Fenmoor has always paid. Brinehold should be grateful.", method: "Law, bribes and wrecks", resources: "Guards, money, the salvage law", leader: "npc-aldric",
      plan: "Wreck the grain ship *Merrow's Pride* on Lamp Night.", power: "4", wealth: "5", cunning: "4", reach: "2", attitude: "wary",
      goal_clock: "clock-wreck", rivals: "@{faction-guild}", assets: "@{place-manor}\nThe harbor watch\nThe salvage court", progress: "3/6",
    },
  },

  // ── Items, creatures, shop and tables ────────────────────────────────────────────────
  {
    ref: "item-lantern", type: "item", name: "Lantern of the Drowned", summary: "A brass lantern that burns blue and never goes out.",
    status: "hidden", art: "item-lantern", tags: ["artifact"],
    fields: { does: "Sheds bright light 60 ft. Undead in the light have disadvantage on attacks. Once a day it can show the way to a drowned person.", rarity: "very rare", attunement: "yes", damage: "2d8", history: "Velura's own lantern. Lighting it on Lanternrock would keep the lamp burning forever." },
  },
  {
    ref: "item-compass", type: "item", name: "Galt's Compass", summary: "A compass that points to the nearest wreck.",
    status: "held", art: "item-compass", party: true,
    fields: { does: "Points to the nearest shipwreck within 10 miles.", rarity: "uncommon", holder: "npc-orrin", history: "Orrin won it from a dead man's crew. It started pointing at the manor last month." },
  },
  {
    ref: "creature-ghoul", type: "creature", name: "Brine ghoul", summary: "Drowned sailors that crawl up out of the marsh at high tide.",
    status: "active", art: "creature-ghoul", tags: ["undead"],
    fields: { statblock: "Brine Ghoul", habitat: "coast, swamp", tactics: "Drag one victim into deep water and hold them under." },
  },
  {
    ref: "creature-eels", type: "creature", name: "Mire eels", summary: "Long grey eels that swarm anything bleeding.", status: "active",
    fields: { statblock: "Swarm of Venomous Snakes", habitat: "swamp, coast", tactics: "Attack whoever is in the water and wounded." },
  },
  {
    ref: "shop", type: "shop", name: "Nix's Boat-Shop", summary: "Odd gear, lamp oil and repairs, sold from a moored barge.", status: "open",
    fields: {
      owner: "npc-nix", where: "place-brinehold",
      inventory: "Lamp oil (flask) | 1 sp | 20\nRope (50 ft) | 1 gp | 6\nSpyglass | 1000 gp | 1\nDiving bell (rental, 1 day) | 25 gp | 1\nPotion of Water Breathing | 180 gp | 2",
      markup: "110", restock: "When a ship comes in", fence: "Yes, at half price, if you don't ask where the oil went.",
    },
  },
  {
    ref: "table-rumors", type: "random_table", name: "Brinehold rumors", summary: "Roll when the party buys a round.",
    fields: {
      rows: "The governor's cellar is full of ship's bells.\nGhouls walk the marsh at high tide.\n2x Captain Galt is selling his ship.\nThe lighthouse keeper talks to someone at night.\nA grain ship is due on Lamp Night.\nNix the gnome will pay for any lens.",
      where: "place-brinehold",
    },
  },
  {
    ref: "table-weather", type: "random_table", name: "Saltmarch weather", summary: "Roll each morning.",
    fields: { rows: "1-2 | Thick fog until noon\n3-4 | Drizzle and wind\n5 | Clear and cold\n6 | Storm rolls in by evening", die: "d6", where: "region" },
  },
  {
    ref: "treasure", type: "treasure_table", name: "Wreck salvage", summary: "Roll when the party searches a wreck.",
    fields: { tier: "1 (levels 1–4)", die: "d20", rows: "1-8 | 2d6 × 10 sp in a sodden purse\n9-14 | A crate of good rope and sailcloth (25 gp)\n15-18 | A sealed letter with the Fenmoor seal\n19-20 | Galt's missing cargo: 150 gp of spice" },
  },
  {
    ref: "mood-tavern", type: "mood", name: "Gull & Anchor tavern noise", summary: "Busy dockside tavern with a shanty.",
    fields: { mood: "tavern", url: "https://tabletopaudio.com/", for: "place-tavern" },
  },
  {
    ref: "mood-chapel", type: "mood", name: "Drowned chapel", summary: "Dripping water and a distant bell.",
    fields: { mood: "dungeon", url: "https://tabletopaudio.com/", for: "place-chapel" },
  },

  // ── Dungeon: the Sunken Chapel ───────────────────────────────────────────────────────
  {
    ref: "site", type: "site", name: "The Sunken Chapel (dungeon)", summary: "A flooded chapel of Velura, now a ghoul nest.", status: "active",
    fields: { theme: "Built by the first lighthouse keepers. Drowned when the marsh rose. Now the ghouls guard what's under the altar.", place: "place-chapel", alarm: "1/6", wandering: "2 brine ghouls\nA swarm of mire eels\nOrrin's crew, looting", check_every: "Every 2 rooms, 1 in 6" },
  },
  {
    ref: "room-1", type: "room", name: "Flooded nave", summary: "Rows of rotten pews in knee-deep water.", status: "explored", parent: "site",
    fields: { key: "1", read_aloud: "Cold water swirls around your knees. Pews lean like broken teeth, and far ahead, something glows under the altar.", exits: "N to 2 (altar), E door to 3", here: "2 brine ghouls under the water", secrets: "DC 13 Perception: drag marks lead to the east door." },
  },
  {
    ref: "room-2", type: "room", name: "The altar", summary: "A raised altar, dry, with a lantern-shaped hollow.", status: "unexplored", parent: "site",
    fields: { key: "2", read_aloud: "The altar rises out of the water like an island. A lantern-shaped hollow is cut into the stone, and it's empty.", exits: "S to 1", here: "Nothing, until someone touches the hollow", trap: "trap", treasure: "Lantern of the Drowned, under a loose slab (DC 15 Investigation)" },
  },
  {
    ref: "room-3", type: "room", name: "Vestry", summary: "A small dry room with the priests' old records.", status: "unexplored", parent: "site",
    fields: { key: "3", read_aloud: "Shelves of swollen books and a desk that someone used recently. A fresh candle stub.", exits: "W to 1", here: "Orrin's crew left a map here", secrets: "The newest ledger is in Old Brine and lists ships by date." },
  },
  {
    ref: "trap", type: "trap", name: "Drowning glyph", summary: "A glyph under the altar floods the room.", status: "armed",
    fields: { trigger: "Lifting the lantern slab without saying a prayer to Velura", dc: "13", effect: "Water rushes in. DC 13 Strength save or be pulled under and restrained for 1 round.", disarm: "DC 15 Religion recognizes the glyph; a Lamp Prayer disarms it.", clue: "Scratched words on the slab: \"Light first.\"" },
  },
  {
    ref: "puzzle", type: "puzzle", name: "The keeper's bells", summary: "Ring the chapel bells in the order of the old lights.", status: "ready",
    fields: { kind: "pattern", setup: "Four bells hang over the water, marked with a gull, a wave, a star and a lamp.", solution: "Star, gull, wave, lamp: the order the lights are lit at dusk.", hint1: "The mural shows dusk on the coast.", hint2: "Which light comes first at night?", hint3: "Stars come out, then gulls go to roost, then the tide, then the lamp.", fail_forward: "Wrong order wakes a ghoul, but the door still opens.", handout: "Sketch of the bell marks" },
  },

  // ── Lore note, ideas, contradiction ─────────────────────────────────────────────────
  {
    ref: "lore-night", type: "lore", name: "The night the lights went out", summary: "The great wreck of 1198, told in every tavern.",
    party: true, tags: ["history"],
    md: "Five years ago the lamp on @{place-lanternrock} went dark during a storm and three ships broke on the rocks. Forty sailors drowned, including Mara's brother. The governor's court took all the salvage.\n\nNobody was ever blamed.",
  },
  { ref: "idea-1", type: "inbox", name: "Ghost ship that only appears in fog?", md: "Could be a front for the wreckers. Or real." },
  { ref: "idea-2", type: "inbox", name: "Nix wants the lighthouse lens", md: "Side quest: borrow the lens, fix it, return it before nightfall." },
  {
    ref: "contradiction", type: "contradiction", name: "When did the Gannet sink?", summary: "Two different dates for the Gannet wreck.", status: "open",
    fields: { a: "npc-mara", b: "lore-night", resolution: "" },
  },

  // ── Campaign: story ─────────────────────────────────────────────────────────────────
  {
    ref: "guide", type: "campaign_guide", name: "Lanterns over Brinehold: player guide", summary: "Coastal mystery: who is wrecking ships, and why?",
    status: "shared",
    fields: {
      tone: "Moody and foggy, with warm taverns and jokes.", char_rules: "Level 1, standard array or point buy, any 2024 Player's Handbook option. Give your character one reason to care about Brinehold.",
      table_rules: "Phones away during scenes. Roll in the open. No PvP.", schedule: "Every other Friday, 6 to 10 pm",
      lines: "Harm to children\nDrowning described in detail", veils: "Torture\nRomance beyond a kiss", x_card: "Tap the lantern card or say 'lamp out'.", check_ins: "Quick thumbs check at each break",
    },
  },
  {
    ref: "arc", type: "arc", name: "The dark lighthouse", summary: "Find out who is putting out the light, and stop the next wreck.", status: "active",
    fields: { question: "Can the party stop the wreckers before Lamp Night?", premise: "Ships keep breaking on the rocks below Brinehold because someone keeps the lighthouse dark.", stakes: "If they fail, the grain ship sinks and Brinehold starves this winter.", villain: "front", current_beat: "beat-2", order: "1" },
  },
  {
    ref: "beat-1", type: "beat", name: "Wreck on the rocks", summary: "The party arrives the morning after a wreck.", status: "done",
    fields: { arc: "arc", order: "1", trigger: "Session 1 opening", detail: "Survivors on the beach, Mara asking for help.", session: "1" },
  },
  {
    ref: "beat-2", type: "beat", name: "The hidden valve", summary: "Someone has been draining the lamp oil.", status: "in play",
    fields: { arc: "arc", order: "2", trigger: "The party spends a night at Lanternrock", detail: "They catch a figure in green at the valve, who escapes to the manor tunnels." },
  },
  {
    ref: "beat-3", type: "beat", name: "Lamp Night", summary: "The wreckers try to sink the grain ship.", status: "planned",
    fields: { arc: "arc", order: "3", trigger: "Greywater 21, in-world", detail: "Storm, dark lighthouse, grain ship, and Fenmoor's men on the cliffs." },
  },
  {
    ref: "thread-1", type: "thread", name: "Who is putting out the light?", summary: "Who is putting out the light?", status: "hot", party: true,
    fields: { stakes: "Another ship breaks on Lamp Night.", last_session: "3", deadline: "21 Greywater" },
  },
  {
    ref: "thread-2", type: "thread", name: "What is Orrin looking for in the chapel?", summary: "What is Orrin looking for in the chapel?", status: "open",
    fields: { stakes: "He takes the lantern and sells it.", last_session: "2" },
  },
  {
    ref: "thread-3", type: "thread", name: "Wren's missing sister", summary: "Where did Wren's sister go after the Gannet wreck?", status: "cooling",
    fields: { last_session: "1" },
  },
  {
    ref: "secret-1", type: "secret", name: "Fenmoor wrecks ships for salvage", summary: "The governor drains the lighthouse and claims the wrecks.", status: "hinted",
    fields: { importance: "3", about: "npc-aldric", believe: "That the lighthouse is cursed." },
  },
  {
    ref: "secret-2", type: "secret", name: "The Lamp-Mother is bribed", summary: "The church's head sold the oil budget.", status: "hidden",
    fields: { importance: "2", about: "church", believe: "The church is poor." },
  },
  {
    ref: "secret-3", type: "secret", name: "The lantern can keep the light lit forever", summary: "Velura's lantern on Lanternrock would end the wrecks.", status: "hidden",
    fields: { importance: "2", about: "item-lantern" },
  },
  {
    ref: "clue-1", type: "clue", name: "Oil-soaked green thread on the valve", summary: "A scrap of sea-green cloth caught on the hidden valve.", status: "found",
    fields: { secret: "secret-1", conclusion: "conclusion", where: "Lanternrock, oil room" },
  },
  {
    ref: "clue-2", type: "clue", name: "Ship's bells in the manor cellar", summary: "Bells from wrecked ships, hung in the manor cellar.", status: "unfound",
    fields: { secret: "secret-1", conclusion: "conclusion", where: "Fenmoor Manor cellar" },
  },
  {
    ref: "clue-3", type: "clue", name: "Wreck ledger in Old Brine", summary: "A ledger listing ships by date, with salvage amounts.", status: "unfound",
    fields: { secret: "secret-1", conclusion: "conclusion" },
  },
  {
    ref: "clue-4", type: "clue", name: "Oil receipts signed by the Lamp-Mother", summary: "The church sold its lamp oil to House Fenmoor.", status: "unfound",
    fields: { secret: "secret-2", where: "Lanternrock records" },
  },
  {
    ref: "conclusion", type: "conclusion", name: "The governor is behind the wrecks", summary: "The party must prove Fenmoor is draining the light.", status: "open",
    fields: { beat: "beat-3", thread: "thread-1" },
  },
  {
    ref: "foreshadow", type: "foreshadow", name: "Green lights on the cliff", summary: "Sailors saw green lanterns on the cliff before each wreck.", status: "reinforced",
    fields: { sets_up: "faction-fenmoor", planted_in: "1", reinforced_in: "2, 3", payoff: "Fenmoor's men use green lanterns to signal the false channel." },
  },
  {
    ref: "moment", type: "moment", name: "Tamsin relights the lamp", summary: "Tamsin lights Velura's lantern at the top of Lanternrock.", status: "idea",
    fields: { pc: "pc-tamsin", scene: "Lamp Night, top of the lighthouse", setup: "She must learn the Lamp Prayers from Ilse first." },
  },
  {
    ref: "pc-arc-brannoc", type: "pc_arc", name: "Brannoc and his father's crew", summary: "", status: "active",
    fields: { pc: "pc-brannoc", arc_question: "Will Brannoc forgive the crew that left his father to drown?", arc_type: "connecting", arc_stage: "inciting incident", obstacle: "Captain Orrin Galt, who sailed away the night his father drowned", struggle: "Anger he has never said out loud", hook: "Orrin asks Brannoc for a favor" },
  },
  {
    ref: "pc-arc-wren", type: "pc_arc", name: "Wren and Orrin's crew", summary: "", status: "active",
    fields: { pc: "pc-wren", arc_question: "Will Wren take over Orrin's crew?", arc_type: "controlling", arc_stage: "inciting incident", obstacle: "The Tide Guild wants the crew too", struggle: "She has never led anyone" },
  },
  {
    ref: "situation", type: "situation", name: "Strike on Lamp Night", summary: "The Tide Guild threatens a strike; the governor threatens back.", status: "brewing",
    fields: { actors: "Tide Guild: safe waters / strike / boats\nHouse Fenmoor: salvage / law and thugs / money", moves: "Guild posts strike notice\nFenmoor arrests a captain\nThe docks riot", nothing: "The strike happens on Lamp Night, and nobody watches the light.", clock: "clock-strike" },
  },
  {
    ref: "front", type: "front", name: "The Wreckers", summary: "Fenmoor's men sinking ships for profit.", status: "active",
    fields: {
      danger: "ambitious organization", impulse: "To profit from every storm",
      portents: "The light goes out on a calm night\nA witness disappears\nThe Lamp-Mother forbids night watches\nThe grain ship is diverted toward Brinehold",
      portents_done: "2", doom: "The grain ship breaks on Lamp Night and Brinehold starves.", stakes: "Will Mara get justice?\nWill Ilse speak up?", cast: "@{npc-aldric}\n@{faction-fenmoor}", clock: "clock-wreck",
    },
  },
  {
    ref: "clock-wreck", type: "clock", name: "The next wreck", summary: "Fenmoor prepares to sink the grain ship.", status: "running",
    fields: { segments: "6", filled: "3", owner: "faction-fenmoor", trigger: "The Merrow's Pride breaks on the rocks." },
  },
  {
    ref: "clock-strike", type: "clock", name: "Dock strike", summary: "The Tide Guild runs out of patience.", status: "running",
    fields: { segments: "4", filled: "1", owner: "faction-guild", trigger: "The harbor shuts down." },
  },
  {
    ref: "event-1", type: "event", name: "Fenmoor hires extra guards", summary: "Twelve new sea-green guards arrive from the capital.", status: "happened",
    fields: { turn: "1", when: "10 Greywater", source: "faction-fenmoor", where: "place-manor" },
  },
  {
    ref: "rumor-1", type: "rumor", name: "The lighthouse is cursed", summary: "\"The lamp's cursed, I tell you. Velura's turned her back on us.\"", status: "heard",
    fields: { truth: "false", where: "place-tavern", source: "faction-fenmoor" },
  },
  {
    ref: "rumor-2", type: "rumor", name: "Bells under the manor", summary: "\"You can hear ship's bells under the manor when the wind's right.\"", status: "unheard",
    fields: { truth: "true", where: "place-brinehold", source: "secret-1" },
  },
  {
    ref: "consequence", type: "consequence", name: "They humiliated the harbor watch", summary: "The party tied up two watchmen on the pier.", status: "pending",
    fields: { caused_by: "pc-brannoc", cause_session: "2", affects: "faction-fenmoor", trigger: "party reaches a place", trigger_place: "place-manor", renown: "-1", effect: "The guard captain recognises Brannoc and demands a fine of 20 gp." },
  },
  {
    ref: "journey", type: "journey", name: "Brinehold to the Sunken Chapel", summary: "Half a day through the marsh at low tide.", status: "done",
    fields: { from: "place-brinehold", to: "place-chapel", miles: "9", mode: "foot", pace: "slow", terrain: "rough", checks: "1/day", chance: "1 in 6", region: "region", log: "Fog all morning. Found Orrin's boat tied up near the chapel." },
  },
  {
    ref: "downtime", type: "downtime", name: "Wren carouses at the docks", summary: "Wren spent two nights buying drinks for sailors.",
    fields: { pc: "pc-wren", activity: "carouse", days: "2", cost: "10 gp", result: "Learned that Orrin's compass points at the manor.", session: "2" },
  },
  {
    ref: "renown", type: "renown", name: "Standing with the Tide Guild", summary: "The dockworkers like the party.",
    fields: { toward: "faction-guild", score: "3", perks: "3 | Free passage on Guild boats\n6 | The Guild will strike if asked\n-3 | Refused at every pier", log: "+2 saved the dock crew (session 2)\n+1 bought a round (session 3)" },
  },
  {
    ref: "loot", type: "loot", name: "Ghoul's silver ring and 40 gp", summary: "Taken from the ghouls in the nave.", status: "held",
    fields: { who: "pc-wren", value: "40 gp", session: "3" },
  },
  {
    ref: "encounter", type: "encounter", name: "Ghouls in the nave", summary: "Brine ghouls rise from the water as the party wades in.", status: "ready",
    fields: { location: "place-chapel", terrain: "Knee-deep water (difficult terrain), pews give half cover, the altar is dry high ground.", foes: "2 × Brine Ghoul @{libid:brine-ghoul} (CR 1) — grab and drown\n1 × Mire eel swarm (CR 2, HP 36, AC 14, round 2) — bite anyone still in the water", tactics: "Pull the weakest PC under and hold them.", morale: "They never flee; they sink back if the lantern is lit.", treasure: "Silver ring, 40 gp" },
  },
  {
    ref: "scene-1", type: "scene", name: "A quiet word with the keeper", summary: "Ilse finally tells the party what she found.", status: "ready",
    fields: {
      kind: "social", goal: "Get Ilse to admit the valve was cut on purpose", location: "place-lanternrock", cast: "@{npc-ilse}",
      read_aloud: "Wind howls up the stair. Sister Ilse stands by the dark lamp, wringing a rag black with oil. She doesn't turn around.",
      dialogue: "@{npc-ilse}: The lamp doesn't go out on its own.\nIf they threaten her: She cries, then shows them the valve.",
      outcomes: "She shows the valve: reveals @{secret-1} hint\nShe names the Lamp-Mother: reveals @{secret-2}", order: "1",
    },
  },
  {
    ref: "scene-2", type: "scene", name: "Dinner at the manor", summary: "Lord Fenmoor invites the party to dinner.", status: "maybe",
    fields: {
      kind: "social", goal: "Learn what Fenmoor knows without showing their hand", location: "place-manor", cast: "@{npc-aldric}",
      read_aloud: "Every window of the manor blazes with light. A servant in sea-green takes your cloaks and leads you to a table set for seven.",
      outcomes: "They spot the bells in the cellar: @{clue-2}\nThey insult him: @{clock-wreck} +1", order: "2",
    },
  },
  {
    ref: "scene-3", type: "scene", name: "Ghouls in the nave", summary: "Fight in the flooded chapel.", status: "ready",
    fields: { kind: "combat", goal: "Reach the altar", location: "place-chapel", read_aloud: "The water goes still. Then, between the pews, pale hands break the surface.", order: "3" },
  },

  // ── Building blocks (features/blocks) ──────────────────────────────────────────────────
  {
    ref: "block-pell", type: "block", name: "Squeeze Old Pell", summary: "Pell saw who rowed out to the rock the night the lamp went dark.", status: "ready",
    fields: {
      scene: JSON.stringify(SAMPLE_SCENES["block-pell"]),
      block_type: "talk", variant: "interrogate", job: "reveal", location: "place-brinehold", cast: "@{npc-pell}",
      talk_interrogate_knows: "He saw two men in Fenmoor livery row out to Lanternrock at dusk.",
      talk_interrogate_lies: "\"I was asleep by sundown, same as every night.\"",
      talk_interrogate_cracks: "Showing him the cut valve, or promising to keep his name out of it.",
      goal: "Find out who was on the rock that night", tension: "Fenmoor's men drink at the next stall",
      read_aloud: "Old Pell guts an eel without looking at it. His eyes follow you the whole way down the pier.",
      outcomes: "He talks: points to @{npc-aldric}\nHe clams up: Fenmoor hears the party is asking questions",
      reward: "A name and a night",
      leads: "@{npc-pell}: \"Ask who paid for new oars this week. Fishermen don't row at dusk.\"\nSmell: lamp oil on Pell's cuffs, the same oil the lighthouse burns\nEvent: one of Fenmoor's men leaves his stall and hurries toward the manor\nInsight 13: Pell keeps glancing at the manor on the hill when he lies",
      stall: "Fenmoor's men stand up from the next stall and walk over, smiling\nPell's daughter runs up: the lighthouse keeper's boat was found adrift",
    },
  },
  {
    ref: "block-chapel", type: "block", name: "Ghouls rise in the nave", summary: "Pale hands break the water between the pews.", status: "ready",
    fields: {
      scene: JSON.stringify(SAMPLE_SCENES["block-chapel"]),
      block_type: "fight", variant: "ambush", job: "showdown", location: "place-chapel",
      fight_ambush_hidden: "Under the black water between the pews", fight_ambush_tipoff: "The water goes still and the frogs stop singing",
      fight_ambush_wants: "Fresh meat, and to keep anyone from the altar", goal: "Reach the altar", tension: "The tide is rising",
      foes: "4 × Ghoul — drag targets under the water", reward: "The bell-rope key on the altar",
      leads: "Sound: the drowned bell rings once from the tower, though nobody pulls it\nClue: the bell-rope key on the altar is stamped with the Fenmoor crest\nPerception 14: wet bootprints lead from the altar to a door behind the font",
      stall: "Two more ghouls surface behind the party, between them and the door\nThe water rises to waist height: moving costs double",
    },
  },

  {
    ref: "block-tide", type: "block", name: "Race the tide to Lanternrock", summary: "The causeway floods in minutes, and Fenmoor's boat is already rowing out.", status: "ready",
    fields: {
      scene: JSON.stringify(SAMPLE_SCENES["block-tide"]),
      block_type: "chase", variant: "race", job: "hook", location: "place-lanternrock",
      chase_race_rival: "Fenmoor's men in a longboat, with the current behind them",
      chase_race_shortcut: "The broken sea wall: half the distance, slick weed and a ten-foot drop",
      chase_race_prize: "Whoever reaches the lamp room first decides if the light burns tonight",
      goal: "Reach the lighthouse before Fenmoor's boat", tension: "The tide rises a foot every round",
      leads: "Sight: Fenmoor's longboat is already halfway to the rock\n@{npc-mara}: \"The sea wall's quicker, if you don't mind your neck.\"\nEvent: the lighthouse lamp flickers on, then off again",
      stall: "The causeway floods behind them: only the sea wall is left\nA rope snaps on Fenmoor's boat and a sack of lamp oil splashes into the water",
    },
  },

  // Spares for session 4 (note on #343: Run had no spare blocks to test Swap in and Reskin).
  {
    ref: "block-footprints", type: "block", name: "Follow the wet footprints", summary: "Someone came up from the water and walked straight through town.", status: "ready",
    fields: {
      block_type: "investigate", variant: "trail", job: "obstacle", location: "place-tavern",
      investigate_trail_leads: "From the slipway, past the Gull & Anchor, to the cellar door of Fenmoor's warehouse.",
      investigate_trail_signs: "Salt-crusted bootprints, a torn scrap of Fenmoor livery, a dropped tidecraft charm.",
      investigate_trail_cold: "Old Pell saw which door they used, for the price of a drink.",
      goal: "Find out who came ashore", tension: "The prints dry out within the hour",
      read_aloud: "The rain has stopped, but the cobbles still shine. Across them runs a line of wet bootprints, far too fresh, leading away from the sea.",
      npc_lines: "@{npc-mara}: Those aren't fishermen's boots. Fishermen don't walk that straight.\n@{npc-pell}: I saw nothing. Buy me a drink and I'll see it again.",
      outcomes: "They follow it to the warehouse: Fenmoor's men are loading lamp oil\nThey lose the trail: a watchman asks what they're doing out so late",
    },
  },
  {
    ref: "block-festival", type: "block", name: "Lamp Night on the quay", summary: "The whole town lights candles for the drowned, and someone uses the crowd.", status: "ready",
    fields: {
      block_type: "downtime", variant: "festival", job: "breather", location: "place-brinehold",
      downtime_festival_festival: "Paper lamps floated out for everyone the sea has taken, with music and hot cider.",
      downtime_festival_contest: "The greased-pole climb for a silver lantern, and a sea-shanty duel at the Gull & Anchor.",
      downtime_festival_undercurrent: "A pickpocket working the crowd is lifting tidecraft charms for Fenmoor.",
      goal: "Rest, meet the town, and notice the thief", tension: "The thief only needs one more charm",
      read_aloud: "Hundreds of paper lamps drift out over the black water. Someone starts a shanty, and the whole quay picks it up.",
      outcomes: "They catch the thief: she points to @{npc-aldric}\nThey enjoy the night: Mara owes them a favor",
    },
  },

  // ── PCs ───────────────────────────────────────────────────────────────────────────────
  {
    ref: "pc-brannoc", type: "pc", name: "Brannoc Ashby", summary: "Human fighter 3", status: "active", art: "pc-brannoc", party: true,
    md: "Ex-soldier turned caravan guard. Big laugh, bigger axe.",
    fields: {
      player: "Sam", ac: "18", hp_max: "31", init: "1", passive: "12", passive_insight: "11", passive_investigation: "10", speed: "30", saves: "Str +5, Con +4",
      goals: "Pay off his father's debts", fears: "Deep water", ties: "@{place-brinehold}, where his father fished", bonds: "@{pc-wren} — she saved his life in a bar fight",
      hook: "His father's boat was one of the wrecks.", hooks: "[planted] His father's debt is owed to House Fenmoor\n[in play] Fear of deep water\nThe old army sergeant who knows him",
      arc_question: "Will Brannoc face the sea?", arc_type: "destroying", obstacle: "@{faction-fenmoor}, who wrecked his father's boat and hold the debt", struggle: "Fear of deep water since the wreck", arc_stage: "rising action", enjoys: "combat, loot", include: "Give him something heavy to lift or break.",
    },
  },
  {
    ref: "pc-wren", type: "pc", name: "Wren Talloway", summary: "Halfling rogue 3", status: "active", art: "pc-wren", party: true,
    fields: {
      player: "Jess", ac: "15", hp_max: "21", init: "4", passive: "15", passive_insight: "13", passive_investigation: "14", speed: "25", saves: "Dex +6, Int +3",
      goals: "Find her sister", fears: "Being forgotten", ties: "@{npc-orrin}, who owes her", bonds: "@{pc-seraphine} — partners in a card scam",
      hook: "Her sister's scarf turns up in the vestry.", hooks: "[in play] Missing sister\n[planted] Orrin's favor", arc_question: "Will Wren find out what happened to her sister?", arc_type: "seeking", struggle: "Grief for a sister who might still be found", arc_stage: "inciting incident",
      enjoys: "talking, puzzles", include: "Locks, secrets and overheard conversations.",
    },
  },
  {
    ref: "pc-seraphine", type: "pc", name: "Seraphine Vold", summary: "Tiefling warlock 3", status: "absent", art: "pc-seraphine", party: true,
    fields: {
      player: "Alex", ac: "13", hp_max: "24", init: "2", passive: "11", passive_insight: "13", passive_investigation: "12", speed: "30", saves: "Wis +3, Cha +5",
      goals: "Break her pact before it comes due", fears: "Her patron's voice in the dark", bonds: "@{pc-tamsin} — Tamsin is trying to save her soul",
      hook: "Her patron whispers from the Drowned Deep.", arc_type: "destroying", arc_stage: "inciting incident", dm_secrets: "Her patron is the thing collecting tidecraft memories.", enjoys: "story, talking",
    },
  },
  {
    ref: "pc-tamsin", type: "pc", name: "Tamsin Reed", summary: "Elf cleric of Velura 3", status: "active", art: "pc-tamsin", party: true,
    fields: {
      player: "Priya", ac: "16", hp_max: "24", init: "0", passive: "14", passive_insight: "16", passive_investigation: "11", speed: "30", saves: "Wis +5, Cha +3",
      goals: "Become a Keeper of the Lantern", fears: "That Velura isn't listening", ties: "@{npc-ilse}, her teacher", bonds: "@{pc-brannoc} — patched him up more times than she can count",
      hook: "Ilse asks her to stand the night watch.", arc_question: "Will Tamsin keep the light?", arc_type: "controlling", obstacle: "The dark tower on @{place-lanternrock} and whatever put the lamp out", struggle: "Duty laid on her by Ilse and the Keepers", arc_stage: "rising action", payoff: "She relights Lanternrock with Velura's lantern.", enjoys: "story, healing",
    },
  },
];

/** Who each PC is played by, for the PC sheets. */
export const PC_SHEETS: Record<string, { want: string; fear: string; voice: string; backstory: string; spells?: string[]; features?: string }> = {
  "pc-brannoc": { want: "Clear his father's name", fear: "Deep water", voice: "Booming, laughs at danger", backstory: "Fifteen years in the Crown's army, then guarding caravans up the coast road. Came home when his father's boat went down.", features: "Second Wind, Action Surge, Great Weapon Fighting" },
  "pc-wren": { want: "Find her sister", fear: "Being forgotten", voice: "Quick, sly, too many questions", backstory: "Grew up picking pockets on the Brinehold docks. Her older sister signed on to the Gannet and never came home.", features: "Sneak Attack 2d6, Cunning Action, Expertise (Stealth, Thieves' Tools)" },
  "pc-seraphine": { want: "Be free of her patron", fear: "Silence", voice: "Soft, dry jokes", backstory: "Made a pact on a sinking ship to save herself. The voice has followed her ever since.", spells: ["Eldritch Blast", "Hex", "Misty Step", "Minor Illusion"] },
  "pc-tamsin": { want: "Keep every light lit", fear: "Velura's silence", voice: "Calm, kind, a little formal", backstory: "Raised in Velura's temple after washing ashore as a child. Studied under Sister Ilse at Lanternrock.", spells: ["Sacred Flame", "Guiding Bolt", "Healing Word", "Spiritual Weapon", "Bless"] },
};

/** Family, rivalries and debts for the relationship graph and family tree. */
export const RELATIONSHIPS: { from: string; to: string; kind: string; label: string; reverse?: string; attitude?: number; dm?: boolean; note?: string }[] = [
  { from: "npc-mara", to: "npc-aldric", kind: "employment", label: "works for", reverse: "employs", attitude: -2 },
  { from: "npc-orrin", to: "npc-mara", kind: "debt", label: "owes a favor to", reverse: "is owed by", attitude: 1 },
  { from: "npc-orrin", to: "pc-wren", kind: "debt", label: "owes", reverse: "is owed by", attitude: 2 },
  { from: "npc-ilse", to: "pc-tamsin", kind: "mentorship", label: "teaches", reverse: "learns from", attitude: 3 },
  { from: "npc-aldric", to: "npc-ilse", kind: "other", label: "pays off", reverse: "is paid by", attitude: 0, dm: true, note: "Through the Lamp-Mother, not directly." },
  { from: "npc-mara", to: "npc-pell", kind: "other", label: "old friend of", reverse: "old friend of", attitude: 2 },
  { from: "faction-guild", to: "faction-fenmoor", kind: "rivalry", label: "rival of", reverse: "rival of", attitude: -2 },
  { from: "npc-aldric", to: "faction-fenmoor", kind: "membership", label: "heads", reverse: "headed by", attitude: 3 },
];

/** Homebrew Library entries (one stat block, one spell, one magic item). */
export const LIBRARY = {
  creature: {
    ref: "brine-ghoul",
    item: {
      name: "Brine Ghoul", size: "Medium", type: "Undead", alignment: "Chaotic Evil",
      armor_class: [{ value: 13, type: "natural armor" }], initiative: { modifier: 2, score: 12 }, hit_points: 30, hit_dice: "5d8", hit_points_roll: "5d8+5",
      speed: { walk: "30 ft.", swim: "30 ft." }, strength: 14, dexterity: 14, constitution: 12, intelligence: 6, wisdom: 10, charisma: 6,
      damage_immunities: ["poison"], condition_immunities: ["Charmed", "Exhaustion", "Poisoned"], senses: { darkvision: "60 ft.", passive_perception: 10 },
      languages: "Understands Common but can't speak", challenge_rating: 1, xp: 200, proficiency_bonus: 2,
      special_abilities: [{ name: "Waterlogged", desc: "The ghoul has advantage on Strength checks and saves while in water." }],
      actions: [
        { name: "Claw", desc: "Melee Attack Roll: +4, reach 5 ft. Hit: 6 (1d8 + 2) Slashing damage, and the target is Grappled (escape DC 12)." },
        { name: "Drag Under", desc: "The ghoul moves up to its speed into water with a creature it has Grappled. The target can't breathe until it escapes." },
      ],
    },
  },
  spell: {
    ref: "lamp-prayer",
    item: { name: "Lamp Prayer", level: 1, school: "Evocation", classes: ["Cleric", "Paladin"], casting_time: "Action", range: "Self (30-foot radius)", components: ["V", "S", "M"], duration: "Concentration, up to 1 minute", desc: ["A soft blue light spreads from you. Undead in the light have disadvantage on attack rolls, and a lit lamp in the area can't be put out by mundane means."] },
  },
  magicItem: {
    ref: "tidecaller-shell",
    item: { name: "Tidecaller Shell", category: "Wondrous Item", rarity: "Uncommon", desc: ["Blow the shell to know the time of the next high and low tide within 10 miles. Once per dawn, it can call a 1-hour fog bank."] },
  },
};

/** Sessions: three played, one prepped, one planned. Times are days before "now". */
export const SESSIONS = [
  {
    number: 1, title: "The wreck of the Gannet's sister", status: "played", daysAgo: 28, date: "1 Greywater 1203", location: "place-brinehold",
    recap: "The party met on the beach at dawn, pulling survivors out of the surf after the *Heron's Wake* broke on the rocks. @{npc-mara} asked for help and pointed them at @{place-lanternrock}, dark again last night. At @{place-tavern} they met @{npc-orrin}, who knew far too much about the wreck.",
    events: [
      { kind: "note", text: "Party met on the beach; pulled 4 survivors out", min: 5 },
      { kind: "moment", text: "Brannoc froze at the waterline. Wren pulled him back.", min: 30, entity: "pc-brannoc" },
      { kind: "improvised", text: "Old Pell sells eels and rumors", min: 55, entity: "npc-pell" },
      { kind: "reveal", text: "Mara: the light was out again", min: 80, entity: "npc-mara" },
      { kind: "thread", text: "Who is putting out the light?", min: 95, entity: "thread-1" },
    ],
    appearances: [["npc-mara", "met"], ["npc-orrin", "met"], ["npc-pell", "met"], ["place-brinehold", "visited"], ["place-tavern", "visited"]],
    seeds: ["Mara wants someone to watch the light on Lampday", "Orrin hinted at work in the marsh"],
  },
  {
    number: 2, title: "A night at Lanternrock", status: "played", daysAgo: 14, date: "8 Greywater 1203", location: "place-lanternrock",
    recap: "The party stood watch at @{place-lanternrock} with @{npc-ilse}. At midnight the lamp sputtered out. @{pc-wren} found a hidden valve draining the oil and a scrap of sea-green cloth. A figure in green escaped down the cliff. On the way back, @{pc-brannoc} tied two harbor watchmen to the pier for 'asking too many questions'.",
    events: [
      { kind: "note", text: "Watch at Lanternrock with Ilse", min: 10 },
      { kind: "clue", text: "Found the green thread on the valve", min: 60, entity: "clue-1" },
      { kind: "combat", text: "Chase on the cliff stair; the figure escaped", min: 90 },
      { kind: "moment", text: "Brannoc ties up the watch. Table in tears laughing.", min: 150, entity: "pc-brannoc" },
      { kind: "loot", text: "Wren pocketed a key from the oil room", min: 170 },
    ],
    appearances: [["npc-ilse", "met"], ["place-lanternrock", "visited"], ["clue-1", "found"], ["faction-fenmoor", "mentioned"]],
    seeds: ["Ilse is hiding something", "The watch captain will want revenge"],
  },
  {
    number: 3, title: "Into the Sunken Chapel", status: "played", daysAgo: 7, date: "12 Greywater 1203", location: "place-chapel",
    recap: "Following @{npc-orrin}'s boat at low tide, the party waded into @{place-chapel}. Brine ghouls rose from the flooded nave and nearly drowned @{pc-tamsin}. In the vestry they found priests' records and signs that someone had been there recently. The altar's lantern hollow was empty.",
    events: [
      { kind: "note", text: "Low tide crossing; fog", min: 5 },
      { kind: "combat", text: "Ghouls in the nave: Tamsin dragged under, saved by Brannoc", min: 45 },
      { kind: "loot", text: "Silver ring and 40 gp from the ghouls", min: 80, entity: "loot" },
      { kind: "note", text: "Orrin's crew left a chart in the vestry", min: 110 },
    ],
    appearances: [["place-chapel", "visited"], ["creature-ghoul", "fought"], ["npc-orrin", "mentioned"]],
    seeds: ["Who took the lantern?", "Brannoc owes Tamsin one"],
  },
  { number: 4, title: "Dinner with the governor", status: "prepped", daysAgo: -3, date: "14 Greywater 1203", location: "place-manor" },
  { number: 5, title: "Lamp Night", status: "planned", daysAgo: -17, date: "21 Greywater 1203", location: "place-lanternrock" },
] as const;

/** Prep for session 4, by the default prep section keys. */
export const PREP_4: Record<string, { text: string; done?: boolean }[]> = {
  characters: [
    { text: "@{pc-brannoc}: the watch captain wants a 20 gp fine", done: true },
    { text: "@{pc-wren}: her sister's scarf could turn up in the cellar", done: true },
    { text: "@{pc-tamsin}: Ilse asks her to keep the Lamp Prayers secret" },
    { text: "@{pc-seraphine} is absent; her patron whispers through a dinner candle next time" },
  ],
  strong_start: [{ text: "A sea-green servant arrives at the Gull & Anchor with a sealed invitation, and a threat folded inside it.", done: true }],
  scenes: [{ text: "Dinner at the manor (social)", done: true }, { text: "Sneaking into the cellar" }, { text: "Ambush on the cliff stair home" }],
  secrets: [
    { text: "Fenmoor's men use green lanterns to fake the channel", done: true },
    { text: "The Lamp-Mother has sold the oil budget for three years" },
    { text: "Ship's bells hang in the manor cellar" },
    { text: "The grain ship is due on Lamp Night" },
  ],
  locations: [{ text: "@{place-manor}: too many lit windows, imported glass, guards in green" }],
  npcs: [{ text: "@{npc-aldric}: warm, slow, never raises his voice", done: true }, { text: "@{npc-mara}: wants proof, not heroes" }],
  monsters: [{ text: "Bandit Captain (guard captain)" }, { text: "Thug × 4" }],
  rewards: [{ text: "Fenmoor's signet ring (proof)" }, { text: "50 gp 'gift' from the governor" }],
};

export const MAPS = {
  world: {
    name: "The Saltmarch", art: "map-world", width: 1600, height: 1100,
    pins: [
      { label: "Brinehold", entity: "place-brinehold", at: [700, 840], icon: "⌂", child: "town" },
      { label: "Lanternrock", entity: "place-lanternrock", at: [560, 900], icon: "★" },
      { label: "Sunken Chapel", entity: "place-chapel", at: [560, 660], icon: "☠", child: "chapel", dm: true },
      { label: "Fenmoor Manor", entity: "place-manor", at: [760, 800], icon: "♜" },
    ],
  },
  town: { name: "Brinehold town", art: "map-town", width: 1400, height: 1000 },
  chapel: { name: "Sunken Chapel: nave", art: "map-chapel", width: 1400, height: 1050 },
};

export const HANDOUTS = [
  { title: "An invitation from Fenmoor Manor", style: "letter", body: "To the brave friends of Brinehold,\n\nLord Aldric Fenmoor requests the pleasure of your company at dinner, the 14th of Greywater, at the eighth bell.\n\nCome as you are. Come alone.\n\n— A. F." },
  { title: "WANTED: The Lamp Thief", style: "wanted", body: "WANTED\nFor sabotage of Lanternrock Light\n\nA figure in green, seen on the cliff stair.\n\nREWARD: 50 GOLD\nfrom the Tide Guild. Ask for Mara Vey.", revealed: true },
  { title: "The keeper's bells", style: "image", body: "Four marks scratched by the chapel bells.", art: "handout-sigil" },
];

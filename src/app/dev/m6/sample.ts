// Sample worldbuilding data for the M6 preview pages (no database). All content is original.
import type { WbRow } from "@/features/worldbuilding/ui";
import { C, id } from "../m1/sample";

const r = (n: number, type: string, name: string, summary: string, fields: Record<string, string> = {}, status = "", campaign_id: string | null = null): WbRow => ({
  id: id(n), type, name, summary, status, tags: [], fields, campaign_id,
});
const m = (n: number, name: string) => `@[${name}](${id(n)})`;

export const m6Rows: WbRow[] = [
  // Peoples
  r(200, "culture", "Saltborn", "Fisherfolk of the Shattered Coast who read the tides like scripture", {
    values: "Thrift, kinship, the sea's due", gameable: "Refusing an offered cup of brine is a mortal insult",
    given_names: "Ysolde, Brann, Maren, Tobin, Isolt, Corwen, Elsbet, Garrow, Hesk, Tamsin, Wenna, Rook",
    family_names: "Varn, Kettle, Marrow, Saltry, Dunmore, Pellow, Trask, Hale",
    place_names: "Duskport, Saltmarsh, Gullhaven, Brineholt, Wrackmouth, Tidewell, Kelpdown",
    language: id(210),
  }, "thriving"),
  r(201, "culture", "The Ashen Court", "Exiled fire-mages who keep their old titles", { values: "Rank, memory, revenge", gameable: "Always introduce yourself with your grandmother's name", given_names: "Ithra, Vaelis, Orrin" }, "scattered"),
  r(210, "language", "Tidecant", "Low, rolling speech full of sea words", { script: "Knotted cords", speakers: "Sailors and smugglers", phrases: "Ebb kel marra = May the tide carry you\nDun saltry = Pay what's owed", glossary: "kel = tide\nmarra = to carry\nwrack = wreckage, also a curse word\nbrinn = family" }, "living"),
  r(10, "npc", "Ysolde Varn", "Harbormaster of Duskport", { culture: id(200) }),
  r(11, "npc", "Brann Kettle", "Innkeeper of the Drowned Eel", { culture: id(200) }),
  r(20, "location", "Duskport", "Fog-bound harbor town on stilts", { culture: id(200) }),
  // Pantheon
  r(300, "deity", "Maren of the Deep", "Goddess of the sea and of debts repaid", { domains: "Sea, Debt, Tempest", symbol: "A hook through a coin", temper: "Patient, then sudden", wants: "The drowned town raised", plane: id(402), relations: `${m(301, "Sol Invictar")} rival, old war\n${m(302, "Wenna")} mother` }, "worshipped"),
  r(301, "deity", "Sol Invictar", "The burning judge", { domains: "Light, War, Law", symbol: "A sun with a sword", temper: "Stern", holy_days: "Longest day", plane: id(403), relations: `${m(300, "Maren")} rival` }, "worshipped"),
  r(302, "deity", "Wenna", "Small goddess of hearths and lost things", { domains: "Hearth, Luck", symbol: "A key on a red string", temper: "Playful", relations: `${m(303, "The Hollow")} enemy` }, "worshipped"),
  r(303, "deity", "The Hollow", "A god nobody admits to praying to", { domains: "Hunger, Secrets", symbol: "An empty bowl", plane: id(404) }, "forgotten"),
  r(310, "church", "The Tithe of Maren", "Dockside church that collects the sea's due", { deity: id(300), ranks: "Deep Mother\nTide-reader\nNet-keeper\nNovice", goal: "Every debt paid by the new moon" }, "active"),
  r(311, "church", "Order of the Bright Blade", "Paladins of Sol", { deity: id(301), ranks: "Sun-marshal\nBlade\nSquire" }, "active"),
  r(312, "church", "The Empty Table", "A cult that feeds the Hollow", { deity: id(303) }, "underground"),
  // Rules
  r(350, "setting", "World rules", "Age of sail, fading magic", { system: "dnd5e", tech: "Sails, crossbows, early clockwork; no gunpowder", travel: "24 miles a day on foot, 60 by ship", currency: "cp = 1\nsp = 10\ngp = 100\n1 crown = 5 gp", laws: "Wrecks belong to whoever touches them first. Debts pass to your children." }),
  r(360, "magic", "Tidecraft", "Magic borrowed from the sea and always paid back", { hardness: "4", source: "The tides and Maren's ledger", costs: "Every spell is a debt. Big spells call in a storm later.", who: "Anyone who signs the ledger", forbidden: "Raising the drowned", commoners: "Useful but dangerous, like a loan shark" }, "common"),
  r(361, "magic", "Ember Rites", "The Ashen Court's old fire magic", { hardness: "2", source: "Memory and grief", costs: "Burns a memory each time", who: "Only those born to the Court" }, "rare"),
  r(370, "house_rule", "Potions as a bonus action", "Drinking a potion yourself is a bonus action; feeding one to someone else is an action", { topic: "combat", quick: "yes" }, "active"),
  r(371, "house_rule", "Flanking gives +2", "Flanking gives +2 to hit instead of advantage", { topic: "combat", quick: "yes" }, "trial"),
  r(372, "house_rule", "Inspiration for backstory", "Bring your backstory into a scene and earn Heroic Inspiration", { topic: "character", quick: "no" }, "active"),
  r(373, "house_rule", "Lingering injuries", "A crit at 0 HP gives a lingering injury", { topic: "death", quick: "yes" }, "retired"),
  // Economy
  r(380, "shop", "Pellow's Chandlery", "Rope, lamps and everything a ship forgets", { owner: id(11), where: id(20), markup: "110", restock: "When a ship comes in", inventory: "Rope (50 ft) | 1 gp | 6\nLantern, hooded | 5 gp | 2\nLamp oil (flask) | 1 sp | 20\nTidecant phrasebook | 2 gp | 1\nShip's biscuit (week) | 5 sp | 0\nPotion of Healing | 50 gp | 2" }, "open"),
  r(381, "shop", "The Ash Market", "Stolen relics of the Ashen Court", { markup: "80", inventory: "Ember-glass shard | 25 gp | 3\nCourt signet (forged) | 1 crown | 1" }, "open"),
  r(390, "treasure_table", "Wreck salvage", "Roll when the party searches a wreck", { tier: "1 (levels 1–4)", die: "d100", rows: "01-40 | 2d6 × 10 sp\n41-70 | 3d6 gp and a waterlogged map\n71-90 | A silver hook pendant worth 25 gp\n91-00 | " + m(40, "Lantern of Low Tide") }),
  r(391, "treasure_table", "Pocket of a smuggler", "", { tier: "1 (levels 1–4)", rows: "1d6 gp\nA coded note\nA key on a red string\nBrass knuckles" }),
  // Random tables (F-12.05)
  r(395, "random_table", "Dockside encounters", "Roll when the party lingers at the harbor", { rows: "3x A gull steals something shiny\n2x {{table:Names}}, a net-mender, wants news from inland\n1d4 smugglers arguing over a crate\nThe tide bell rings out of turn\nFog rolls in: {{table:Weather}}" }),
  r(396, "random_table", "Names", "Saltborn names", { rows: "{{table:Saltborn given}} {{table:Saltborn family}}", where: id(200) }),
  r(397, "random_table", "Saltborn given", "", { rows: "Ysolde\nBrann\nMaren\nTobin\nIsolt\nCorwen\nWenna" }),
  r(398, "random_table", "Saltborn family", "", { rows: "Varn\nKettle\nMarrow\nSaltry\nTrask" }),
  r(399, "random_table", "Road encounters", "Roll on a hit while traveling", { rows: "3x 1d4 wolves, hungry and wary\n2x A tinker's cart with a broken wheel\n{{table:Names}}, a lost pilgrim\nBandits at a toll they invented" }),
  r(394, "random_table", "Weather", "Coast weather", { rows: "3x Sea fog until noon\n2x Salt wind and spray\nSquall from the west\nClear and cold", where: id(200) }),
  // Travel and downtime (F-04.08)
  r(440, "journey", "Duskport to Saltmarsh Mill", "Check on the burned mill", { from: id(20), to: id(22), miles: "40", mode: "foot", pace: "normal", terrain: "rough", checks: "1/day", chance: "1 in 6", region: id(200) }, "planned", C),
  r(445, "downtime", "Mira: research", "", { pc: id(51), activity: "research", days: "5", cost: "10 gp", result: "Solid result (d20 14 + 3 = 17). Two useful facts.", session: "4" }, "", C),
  r(50, "pc", "Rook", "Human fighter 3", {}, "active", C),
  r(51, "pc", "Mira", "Tiefling warlock 3", {}, "active", C),
  r(52, "pc", "Tamsin", "Halfling rogue 3", {}, "active", C),
  r(40, "item", "Lantern of Low Tide", "A brass lantern that shows drowned things"),
  r(395, "loot", "Coin purse from the mill", "", { value: "40 gp", session: "4" }, "held", C),
  r(396, "loot", "Silver hook pendant", "", { value: "25 gp", session: "4", who: id(51) }, "held", C),
  r(397, "loot", "Lantern of Low Tide", "", { session: "3", who: id(52), item: id(40) }, "held", C),
  r(398, "loot", "Smuggler's brass knuckles", "", { value: "2 gp", session: "2" }, "sold", C),
  // Cosmos
  r(400, "plane", "The Shattered Coast", "The world the party lives in", { kind: "material", traits: "Normal, but the tides are a little too strong", connections: `${m(401, "The Fogway")} via sea mist at dusk\n${m(402, "The Drowned Deep")} through the bay` }, "reachable"),
  r(401, "plane", "The Fogway", "Grey roads between worlds", { kind: "transitive", connections: `${m(403, "The Burning Court")}\n${m(405, "Ember Halls")}` }, "reachable"),
  r(402, "plane", "The Drowned Deep", "Where everything the sea takes ends up", { kind: "inner", traits: "Water you can breathe, slowly" }, "sealed"),
  r(403, "plane", "The Burning Court", "Sol's citadel of judgment", { kind: "outer" }, "reachable"),
  r(404, "plane", "The Hollow Below", "Nothing, hungry", { kind: "outer", connections: `${m(402, "The Drowned Deep")} cracks in the seabed` }, "unknown"),
  r(405, "plane", "Ember Halls", "The Ashen Court's lost home", { kind: "demiplane" }, "lost"),
  // Calendar, timeline, health
  r(430, "calendar", "Coast Reckoning", "12 months of 30 days, 10-day weeks", {
    today: "12 Harvest 1203",
    months: "Deepfrost 30\nThaw 30\nSeedtime 30\nRainmoot 30\nBloom 30\nHighsun 30\nGoldfield 30\nHarvest 30\nLeaffall 30\nMistmoot 30\nDarkening 30\nYearsend 30",
    weekdays: "First, Second, Third, Fourth, Fifth, Sixth, Seventh, Eighth, Ninth, Tenth",
    moons: "Pale Moon 30\nRed Eye 23 offset 4",
    seasons: "Spring = Seedtime 1\nSummer = Highsun 1\nAutumn = Leaffall 1\nWinter = Darkening 1",
    holidays: "Midwinter = Deepfrost 15\nTide Feast = Harvest 18\nHighharvest = Harvest 30\nMistmoot Eve = Leaffall 30",
    eras: "Age of Ash = 0-1100\nAge of Salt = 1101-",
  }),
  r(440, "event", "The Sundering of the Coast", "The sea swallowed the old capital", { date: "40", end: "52", who: `${m(300, "Maren of the Deep")} demanded her due` }, "happened"),
  r(441, "event", "The Ashen Court is exiled", "", { date: "Mistmoot 1088" }, "happened"),
  r(442, "event", "Founding of Duskport", "", { date: "1 Seedtime 1102", place: id(20) }, "happened"),
  r(443, "event", "The Tide Guild charter", "", { date: "1187", place: id(20) }, "happened"),
  r(444, "event", "Saltmarsh Mill burns", "Nobody saw who lit it", { date: "3 Harvest 1203", place: id(22), who: `${m(10, "Ysolde Varn")}` }, "happened"),
  r(445, "event", "Tide Feast", "The guild collects its yearly tithe", { date: "18 Harvest 1203", place: id(20) }, "planned"),
  r(446, "event", "Old war with the Burning Court", "", { date: "the before-times" }, "rumored"),
  r(22, "location", "Saltmarsh Mill", "Burned-out tide mill", {}),
  r(21, "location", "The Drowned Eel", "Low tavern over the water", { culture: id(200) }),
  r(450, "contradiction", "Two ages for Brann Kettle", "Session 2 said 40, the inn note says 60", { a: id(11), b: id(21) }, "open"),
  r(451, "contradiction", "Who founded Duskport", "", { a: id(20), b: id(442), resolution: "Both: the guild built it, Ysolde's family named it" }, "resolved"),
  r(460, "npc", "Dock guard", "", { role: "guard" }),
  r(461, "faction", "The Grey Gulls", "", {}),
  r(12, "npc", "Captain Marrow", "", {}),
  // Sound
  r(420, "mood", "Tavern night", "Lutes and chatter", { mood: "tavern", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }),
  r(421, "mood", "Storm battle", "Drums and thunder", { mood: "combat", url: "https://open.spotify.com/playlist/37i9dQZF1DX8MAGbpG4rFv" }),
  r(422, "mood", "Dripping caves", "", { mood: "dungeon", url: "https://example.com/audio/caves.mp3" }),
  r(423, "mood", "Fog and gulls", "", { mood: "travel", url: "https://example.com/audio/fog.ogg" }),
  r(424, "mood", "Funeral at sea", "", { mood: "sad", url: "https://tabletopaudio.com/" }),
];

export const m6Sessions = [
  { id: "s3", number: 3, title: "The drowned bell", in_world_date: "1 Harvest 1203", campaign_id: C },
  { id: "s4", number: 4, title: "Smoke over the marsh", in_world_date: "4 Harvest 1203", campaign_id: C },
  { id: "s5", number: 5, title: "", in_world_date: "12 Harvest 1203", campaign_id: C },
];

/** Next session's prep mentions these; Captain Marrow and the dock guard are thin. */
export const m6Upcoming = [id(10), id(12), id(460)];

/** Links as saving would write them: every link field and @-mention in the sample rows. */
export const m6Links = m6Rows.flatMap((r) =>
  Object.values(r.fields).flatMap((v) => [...v.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}/g)].map((m) => ({ source_id: r.id, target_id: m[0] }))),
);

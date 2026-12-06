// Imports painted fantasy portraits from Battle for Wesnoth (GPL v2+ / CC BY-SA 4.0) into the
// homebrew picture library: public/art/portraits/*.webp plus src/features/compendium/art-catalog.json.
// Core unit portraits are named from their folder and file (GROUP and ONE below); named characters from
// the campaigns get plain-English titles and search words from portrait-art-campaigns.json.
// Run after changing the list below:
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/wesnoth/wesnoth.git /tmp/wesnoth
//   git -C /tmp/wesnoth sparse-checkout set data/core/images/portraits $(git -C /tmp/wesnoth ls-tree -r --name-only HEAD data/campaigns | grep images/portraits/ | sed 's|/[^/]*$||' | sort -u)
//   node scripts/portrait-art.mjs /tmp/wesnoth
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(createRequire(import.meta.url).resolve("next"));
const sharp = require("sharp");

const SRC = process.argv[2];
if (!SRC) throw new Error("Pass the path of a Wesnoth checkout.");
const DIR = join(SRC, "data/core/images/portraits");
const OUT = join(import.meta.dirname, "../public/art/portraits");
const CATALOG = join(import.meta.dirname, "../src/features/compendium/art-catalog.json");
const SIZE = 320;

/** Words a DM would search for, by folder. */
const GROUP = {
  drakes: { noun: "Drake", tags: ["drake", "dragonborn", "dragon", "draconic", "winged"] },
  dunefolk: { noun: "Dunefolk", tags: ["human", "desert", "nomad", "npc", "merchant"] },
  dwarves: { noun: "Dwarf", tags: ["dwarf", "dwarven", "npc"] },
  elves: { noun: "Elf", tags: ["elf", "elven", "npc", "fey"] },
  goblins: { noun: "Goblin", tags: ["goblin", "hobgoblin", "bugbear"] },
  humans: { noun: "Human", tags: ["human", "npc", "person"] },
  merfolk: { noun: "Merfolk", tags: ["merfolk", "mermaid", "merman", "triton", "sea", "water", "aquatic"] },
  monsters: { noun: "", tags: ["monster", "beast", "creature"] },
  nagas: { noun: "Naga", tags: ["naga", "yuan", "ti", "serpent", "snake"] },
  orcs: { noun: "Orc", tags: ["orc", "orcish", "half"] },
  saurians: { noun: "Saurian", tags: ["lizardfolk", "lizard", "kobold", "saurian", "reptile"] },
  trolls: { noun: "Troll", tags: ["troll", "giant"] },
  undead: { noun: "", tags: ["undead"] },
  wolves: { noun: "", tags: ["wolf", "worg", "beast", "animal"] },
  woses: { noun: "", tags: ["treant", "tree", "plant", "druid", "forest", "fey"] },
};

/** Better names and extra search words for single pictures. Files not listed use their own name. */
const ONE = {
  "drakes/burner": { tags: ["fire", "red"] },
  "drakes/flameheart": { tags: ["fire"] },
  "drakes/inferno": { tags: ["fire"] },
  "dunefolk/herbalist": { tags: ["healer", "apothecary", "alchemist"] },
  "dwarves/dragonguard": { tags: ["gunner", "artificer"] },
  "dwarves/gryphon-rider": { tags: ["gryphon", "griffon", "rider"] },
  "dwarves/lord": { tags: ["king", "noble", "chief"] },
  "dwarves/runemaster": { tags: ["smith", "blacksmith", "rune", "artificer", "cleric"] },
  "dwarves/thunderer": { tags: ["gunner", "rifle"] },
  "dwarves/ulfserker": { tags: ["berserker", "barbarian"] },
  "elves/archer": { tags: ["bow", "ranger"] },
  "elves/druid": { tags: ["healer", "druid", "nature"] },
  "elves/high-lord": { tags: ["noble", "king", "lord"] },
  "elves/lady": { tags: ["noble", "queen", "princess"] },
  "elves/lord": { tags: ["noble", "prince"] },
  "elves/shaman": { tags: ["druid", "healer", "nature"] },
  "elves/shyde": { tags: ["fairy", "faerie", "pixie", "sprite", "fey"] },
  "elves/sorceress": { tags: ["mage", "wizard", "sorcerer", "warlock"] },
  "elves/sylph": { tags: ["fairy", "faerie", "pixie", "fey", "mage"] },
  "goblins/direwolver": { tags: ["wolf", "rider", "worg"] },
  "goblins/wolf-rider": { tags: ["wolf", "rider", "worg"] },
  "goblins/pillager": { tags: ["raider", "bandit"] },
  "goblins/rouser": { tags: ["chief", "boss", "leader"] },
  "goblins/rouser-2": { tags: ["chief", "boss", "leader"] },
  "humans/assassin": { tags: ["rogue", "ninja", "killer"] },
  "humans/bandit": { tags: ["thug", "brigand", "rogue", "criminal"] },
  "humans/bowman": { tags: ["archer", "bow", "guard"] },
  "humans/cavalier": { tags: ["knight", "rider", "horse"] },
  "humans/cavalryman": { tags: ["knight", "rider", "horse", "soldier"] },
  "humans/dark-adept": { title: "Dark adept", tags: ["cultist", "warlock", "necromancer", "sorcerer", "mage", "evil"] },
  "humans/duelist": { tags: ["fighter", "swashbuckler", "rogue", "noble"] },
  "humans/fencer": { tags: ["fighter", "swashbuckler", "rogue", "duelist"] },
  "humans/footpad": { tags: ["rogue", "thief", "street", "urchin"] },
  "humans/general": { tags: ["noble", "commander", "lord", "captain"] },
  "humans/grand-knight": { tags: ["knight", "paladin", "rider", "horse"] },
  "humans/grand-knight-2": { tags: ["knight", "paladin", "rider", "horse"] },
  "humans/halberdier": { tags: ["guard", "soldier", "watch"] },
  "humans/heavy-infantry": { tags: ["guard", "soldier", "fighter", "armor"] },
  "humans/horseman": { tags: ["knight", "rider", "horse"] },
  "humans/huntsman": { tags: ["hunter", "ranger", "trapper"] },
  "humans/iron-mauler": { tags: ["knight", "fighter", "armor", "black"] },
  "humans/knight": { tags: ["paladin", "rider", "horse"] },
  "humans/lieutenant": { tags: ["captain", "commander", "noble", "officer"] },
  "humans/mage": { tags: ["wizard", "sorcerer", "scholar", "apprentice"] },
  "humans/mage-arch": { title: "Arch mage", tags: ["wizard", "sorcerer", "archmage", "old", "sage"] },
  "humans/mage-light": { title: "Mage of light", tags: ["cleric", "priest", "wizard", "holy", "healer"] },
  "humans/mage-red": { title: "Red mage", tags: ["wizard", "sorcerer", "fire", "battle"] },
  "humans/mage-silver": { title: "Silver mage", tags: ["wizard", "sorcerer", "teleport"] },
  "humans/mage-white": { title: "White mage", tags: ["cleric", "priest", "healer", "wizard", "holy"] },
  "humans/marshal": { tags: ["commander", "general", "noble", "lord"] },
  "humans/marshal-2": { tags: ["commander", "general", "noble", "lord"] },
  "humans/master-at-arms": { tags: ["fighter", "duelist", "trainer", "veteran"] },
  "humans/master-bowman": { tags: ["archer", "bow", "ranger"] },
  "humans/necromancer": { tags: ["warlock", "cultist", "evil", "wizard", "lich"] },
  "humans/outlaw": { tags: ["bandit", "thug", "rogue", "criminal"] },
  "humans/paladin": { tags: ["knight", "holy", "cleric", "rider"] },
  "humans/peasant": { tags: ["commoner", "farmer", "villager", "townsfolk"] },
  "humans/ranger": { tags: ["hunter", "scout", "hooded"] },
  "humans/royal-guard": { tags: ["guard", "knight", "soldier"] },
  "humans/royal-warrior": { tags: ["guard", "knight", "champion"] },
  "humans/ruffian": { tags: ["thug", "commoner", "brawler", "tavern"] },
  "humans/sergeant": { tags: ["soldier", "guard", "captain", "officer", "veteran"] },
  "humans/spearman": { tags: ["soldier", "guard", "watch"] },
  "humans/spearman-2": { tags: ["soldier", "guard", "watch"] },
  "humans/swordsman": { tags: ["soldier", "fighter", "guard"] },
  "humans/swordsman-2": { tags: ["soldier", "fighter", "guard"] },
  "humans/swordsman-3": { tags: ["soldier", "fighter", "guard"] },
  "humans/thief": { tags: ["rogue", "pickpocket", "burglar"] },
  "humans/thug": { tags: ["bandit", "brawler", "commoner", "tavern"] },
  "humans/trapper": { tags: ["hunter", "ranger", "woodsman"] },
  "humans/woodsman": { tags: ["hunter", "commoner", "villager", "farmer"] },
  "merfolk/enchantress": { tags: ["mage", "sorcerer", "sea", "witch"] },
  "merfolk/priestess": { tags: ["cleric", "priest", "healer"] },
  "merfolk/initiate": { tags: ["mage", "apprentice"] },
  "merfolk/initiate-2": { tags: ["mage", "apprentice"] },
  "monsters/ant-fire": { title: "Fire ant", tags: ["ant", "insect", "giant", "bug"] },
  "monsters/ant-fire-queen": { title: "Fire ant queen", tags: ["ant", "insect", "giant", "bug"] },
  "monsters/ant-firebane": { title: "Firebane ant", tags: ["ant", "insect", "giant", "bug"] },
  "monsters/ant-firebomb": { title: "Firebomb ant", tags: ["ant", "insect", "giant", "bug"] },
  "monsters/ant-giant": { title: "Giant ant", tags: ["ant", "insect", "bug"] },
  "monsters/ant-queen": { title: "Ant queen", tags: ["ant", "insect", "giant", "bug"] },
  "monsters/ant-soldier": { title: "Soldier ant", tags: ["ant", "insect", "giant", "bug"] },
  "monsters/bat": { tags: ["animal", "swarm"] },
  "monsters/bat-dread": { title: "Dread bat", tags: ["bat", "vampire", "giant"] },
  "monsters/bat-red": { title: "Blood bat", tags: ["bat", "vampire"] },
  "monsters/bear": { tags: ["animal", "brown", "grizzly", "owlbear"] },
  "monsters/bear-alt": { title: "Bear", tags: ["animal", "grizzly", "owlbear", "dire"] },
  "monsters/big-icemonax": { title: "Great icemonax", tags: ["ice", "frost", "armadillo"] },
  "monsters/small-icemonax": { title: "Icemonax", tags: ["ice", "frost", "armadillo"] },
  "monsters/black-stallion": { tags: ["horse", "mount", "steed", "animal"] },
  "monsters/dark-horse": { tags: ["horse", "mount", "steed", "animal", "nightmare"] },
  "monsters/great-horse": { tags: ["horse", "mount", "steed", "warhorse", "animal"] },
  "monsters/horse": { tags: ["mount", "steed", "pony", "animal"] },
  "monsters/white-horse": { tags: ["horse", "mount", "steed", "unicorn", "animal"] },
  "monsters/nightmare": { tags: ["horse", "fiend", "demon", "steed"] },
  "monsters/caribe": { tags: ["fish", "piranha", "sahuagin", "sea"] },
  "monsters/caribe-hunter": { tags: ["fish", "piranha", "sahuagin", "sea"] },
  "monsters/crocodile": { tags: ["alligator", "animal", "swamp", "reptile"] },
  "monsters/cuttlefish": { tags: ["octopus", "squid", "sea", "tentacle"] },
  "monsters/deep-tentacle": { tags: ["tentacle", "aberration", "sea", "kraken", "lurker"] },
  "monsters/dragonfly": { tags: ["insect", "giant", "bug"] },
  "monsters/falcon": { tags: ["hawk", "bird", "eagle", "animal"] },
  "monsters/falcon-elder": { title: "Elder falcon", tags: ["hawk", "bird", "eagle", "giant"] },
  "monsters/fire-dragon": { title: "Fire dragon", tags: ["dragon", "red", "wyrm", "fire"] },
  "monsters/fire_guardian": { title: "Fire guardian", tags: ["elemental", "fire", "spirit"] },
  "monsters/fire_wraith_A": { title: "Fire wraith", tags: ["elemental", "fire", "wraith", "spirit", "demon"] },
  "monsters/giant-mudcrawler": { title: "Giant mudcrawler", tags: ["elemental", "earth", "mud", "golem", "ooze"] },
  "monsters/mudcrawler": { tags: ["elemental", "earth", "mud", "ooze", "slime"] },
  "monsters/giant-rat": { title: "Giant rat", tags: ["rat", "vermin", "animal", "sewer"] },
  "monsters/giant-spider": { title: "Giant spider", tags: ["spider", "drider", "arachnid"] },
  "monsters/jumping-spider": { title: "Jumping spider", tags: ["spider", "arachnid", "giant"] },
  "monsters/gryphon": { tags: ["griffon", "griffin", "flying", "mount"] },
  "monsters/herald": { tags: ["bird", "crow", "raven", "phoenix", "magic"] },
  "monsters/jinn": { tags: ["djinni", "genie", "efreeti", "elemental", "air"] },
  "monsters/jumpcat": { tags: ["cat", "panther", "displacer", "beast"] },
  "monsters/kraken": { tags: ["octopus", "squid", "sea", "tentacle"] },
  "monsters/naiad": { tags: ["water", "elemental", "spirit", "fey", "nymph"] },
  "monsters/nibbler": { tags: ["fish", "shark", "sea"] },
  "monsters/ogre": { tags: ["giant", "brute", "oni", "hill"] },
  "monsters/young-ogre": { title: "Young ogre", tags: ["ogre", "giant", "brute", "ogrillon"] },
  "monsters/raven": { tags: ["crow", "bird", "animal"] },
  "monsters/redtail-cat": { title: "Redtail cat", tags: ["cat", "panther", "beast"] },
  "monsters/tritail-cat": { title: "Tritail cat", tags: ["cat", "panther", "displacer", "beast"] },
  "monsters/roc": { tags: ["bird", "eagle", "giant", "flying"] },
  "monsters/scamperer": { tags: ["lizard", "beast", "reptile"] },
  "monsters/scarab": { tags: ["beetle", "insect", "bug"] },
  "monsters/scorpion": { tags: ["giant", "arachnid"] },
  "monsters/scorpion-elder": { title: "Elder scorpion", tags: ["scorpion", "giant", "arachnid"] },
  "monsters/scorpion-rock": { title: "Rock scorpion", tags: ["scorpion", "giant", "arachnid"] },
  "monsters/scuttler": { tags: ["crab", "beast", "monster"] },
  "monsters/sea-serpent": { title: "Sea serpent", tags: ["serpent", "dragon", "sea", "snake", "leviathan"] },
  "monsters/water-serpent": { title: "Water serpent", tags: ["serpent", "sea", "snake", "hydra"] },
  "monsters/seahorse": { tags: ["sea", "horse", "mount"] },
  "monsters/stoat": { tags: ["weasel", "animal"] },
  "monsters/war-harbinger": { title: "War harbinger", tags: ["bird", "raven", "crow", "omen"] },
  "monsters/woodland_boar": { title: "Woodland boar", tags: ["boar", "pig", "animal"] },
  "monsters/wyvern": { tags: ["dragon", "drake", "flying", "green"] },
  "monsters/yeti": { tags: ["ape", "snow", "ice", "sasquatch"] },
  "nagas/naga-mace_warrior1": { title: "Naga mace warrior" },
  "nagas/naga-mace_warrior2": { title: "Naga mace warrior" },
  "nagas/naga-mace_warrior3": { title: "Naga mace warrior" },
  "nagas/naga-ophidian": { title: "Naga ophidian" },
  "nagas/naga-ringcaster": { title: "Naga ringcaster", tags: ["mage", "sorcerer"] },
  "orcs/archer": { tags: ["bow"] },
  "orcs/assassin": { tags: ["rogue", "poison"] },
  "orcs/grunt": { tags: ["warrior", "brute", "soldier"] },
  "orcs/ruler": { tags: ["chief", "warlord", "king", "boss"] },
  "orcs/ruler-2": { tags: ["chief", "warlord", "king", "boss"] },
  "orcs/sovereign": { tags: ["chief", "warlord", "king", "boss"] },
  "orcs/warlord": { tags: ["chief", "boss", "leader"] },
  "orcs/slurbow": { tags: ["crossbow", "archer"] },
  "saurians/augur": { tags: ["shaman", "mage", "cleric", "kobold"] },
  "saurians/skirmisher": { tags: ["spear", "kobold", "warrior"] },
  "trolls/troll-shaman": { tags: ["shaman", "mage"] },
  "trolls/troll-rocklobber": { tags: ["giant", "stone", "rock", "hill"] },
  "trolls/whelp": { tags: ["young"] },
  "undead/ancient-lich": { title: "Ancient lich", tags: ["lich", "skeleton", "necromancer", "demilich"] },
  "undead/brown-lich": { title: "Lich", tags: ["lich", "skeleton", "necromancer"] },
  "undead/lich": { tags: ["skeleton", "necromancer"] },
  "undead/archer": { title: "Skeleton archer", tags: ["skeleton", "bow"] },
  "undead/banebow": { tags: ["skeleton", "archer", "bow"] },
  "undead/bone-shooter": { title: "Bone shooter", tags: ["skeleton", "archer", "bow"] },
  "undead/skeleton": { tags: ["warrior", "bones"] },
  "undead/revenant": { tags: ["skeleton", "warrior", "knight"] },
  "undead/deathblade": { tags: ["skeleton", "warrior"] },
  "undead/death-knight": { title: "Death knight", tags: ["skeleton", "knight", "blackguard"] },
  "undead/skeletal_rider": { title: "Skeletal rider", tags: ["skeleton", "horse", "knight"] },
  "undead/draug": { tags: ["wight", "barrow", "zombie", "draugr"] },
  "undead/draug-2": { title: "Draug", tags: ["wight", "barrow", "zombie", "draugr"] },
  "undead/ghost": { tags: ["spirit", "specter", "haunt", "poltergeist"] },
  "undead/ghoul": { tags: ["ghast", "zombie", "corpse"] },
  "undead/nightgaunt": { tags: ["shadow", "spirit", "wraith", "demon"] },
  "undead/shadow": { tags: ["spirit", "wraith", "specter"] },
  "undead/spectre": { title: "Specter", tags: ["spirit", "ghost", "wraith"] },
  "undead/wraith": { tags: ["spirit", "ghost", "specter"] },
  "undead/soulless": { tags: ["zombie", "corpse"] },
  "undead/walking-corpse": { title: "Walking corpse", tags: ["zombie", "corpse"] },
  "wolves/wolf-chewing": { title: "Wolf" },
  "wolves/wolf-dark": { title: "Dark wolf", tags: ["dire", "shadow"] },
  "wolves/wolf-great": { title: "Great wolf", tags: ["dire", "winter"] },
  "wolves/wolf-red": { title: "Red wolf" },
  "woses/ancient-wose": { title: "Ancient wose" },
  "woses/wose": { title: "Wose" },
};

/** Left out: ships, an egg, a piglet, and undead animals that read as clutter. */
const SKIP = /^(transport\/|monsters\/(ant-egg|piglet)$|undead\/zombie-(?!goblin|troll|dwarf|drake|wose|rider))/;

const pretty = (s) => s.replace(/_[A-Z0-9]$/, "").replace(/-\d$/, "").replace(/[-_]/g, " ").replace(/\d+$/, "").trim();
const cap = (s) => s.replace(/^\w/, (c) => c.toUpperCase());

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const commit = execFileSync("git", ["-C", SRC, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const out = [];
for (const group of readdirSync(DIR).sort()) {
  const g = GROUP[group];
  if (!g) continue;
  for (const file of readdirSync(join(DIR, group)).sort()) {
    const base = file.replace(/\.(webp|png)$/, "");
    const key = `${group}/${base}`;
    if (SKIP.test(key)) continue;
    const female = base.includes("+female");
    const name = base.replace("+female", "");
    const one = ONE[`${group}/${name}`] ?? {};
    let title = one.title ?? cap(pretty(name).replace(/^zombie /, "zombie "));
    if (!one.title && g.noun && !title.toLowerCase().startsWith(g.noun.toLowerCase())) title = `${g.noun} ${title.toLowerCase()}`;
    if (female) title += " (woman)";
    const id = `${group}-${base.replace("+", "-").replace(/_/g, "-").toLowerCase()}`;
    const words = new Set([...pretty(name).toLowerCase().split(" "), ...g.tags, ...(one.tags ?? []), ...(female ? ["woman", "female"] : []), ...(group === "undead" && name.startsWith("zombie") ? ["zombie", "corpse"] : [])]);
    await sharp(join(DIR, group, file)).resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 78, alphaQuality: 90 }).toFile(join(OUT, `${id}.webp`));
    out.push({ id, title, tags: [...words].filter((w) => w.length >= 2), source: `data/core/images/portraits/${group}/${file}` });
  }
}
const CAMPAIGNS = JSON.parse(readFileSync(join(import.meta.dirname, "portrait-art-campaigns.json"), "utf8"));
for (const c of CAMPAIGNS) {
  const [, , campaign] = c.source.split("/");
  const base = c.source.split("/").pop().replace(/\.(webp|png)$/, "");
  const id = `c-${campaign}-${base}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await sharp(join(SRC, c.source)).resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 78, alphaQuality: 90 }).toFile(join(OUT, `${id}.webp`));
  out.push({ id, title: c.title, tags: c.tags, source: c.source });
}
writeFileSync(CATALOG, JSON.stringify({ commit, pictures: out }, null, 1) + "\n");
// Credits and license text beside the pictures.
const about = readFileSync(join(SRC, "data/core/about.cfg"), "utf8");
const artSection = about.slice(about.indexOf('title = _"Artwork and Graphics"'), about.indexOf('title = _"Music"'));
const artists = [...artSection.matchAll(/name = "([^"]+)"/g)].map((m) => m[1]).join(", ");
copyFileSync(join(SRC, "COPYING"), join(OUT, "COPYING-GPL-2.0.txt"));
writeFileSync(
  join(OUT, "CREDITS.md"),
  `# Portrait art credits

These portraits come from [Battle for Wesnoth](https://www.wesnoth.org) (source: https://github.com/wesnoth/wesnoth, commit ${commit}, folders data/core/images/portraits and data/campaigns/*/images/portraits).

Artists: the Battle for Wesnoth art team, as credited in Wesnoth's data/core/about.cfg ("Artwork and Graphics"): ${artists}.

License: GNU GPL v2 or later, or Creative Commons BY-SA 4.0 (https://wiki.wesnoth.org/Wesnoth:Copyrights). A copy of the GPL v2 is in COPYING-GPL-2.0.txt beside this file. They keep their own license here; they are not covered by DM Tool's own license. Changes: resized to ${SIZE} px and saved as WebP by scripts/portrait-art.mjs.

| File | Name in DM Tool | Wesnoth source file |
|---|---|---|
${out.map((p) => `| ${p.id}.webp | ${p.title} | ${p.source} |`).join("\n")}
`,
);
console.log(`${out.length} portraits from wesnoth ${commit.slice(0, 7)}`);

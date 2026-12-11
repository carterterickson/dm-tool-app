// Review #553 (Carter, Dec 10): "the user shouldn't have to put 'red skin' for a tiefling". What
// every fantasy player already pictures for a species or a well-known creature goes to the picture
// and 3D generators on its own. Each trait is tagged with what it is about (skin, horns, tail…), so
// anything the DM wrote about that part wins: "blue skin" drops the usual red skin, "no tail" in
// Must not drops the tail. Pure and tested. Words are our own plain descriptions.

export type LookTopic =
  | "skin" | "horns" | "tail" | "eyes" | "ears" | "hair" | "build" | "height" | "face" | "wings"
  | "scales" | "fur" | "feathers" | "beak" | "shell" | "legs" | "arms" | "body" | "glow" | "teeth" | "head";

type Trait = [LookTopic, string];
type Look = { name: string; words: string[]; traits: Trait[] };

/** Words that say the DM wrote about a topic. */
const TOPIC_WORDS: Record<LookTopic, string[]> = {
  skin: ["skin", "skinned", "complexion"],
  horns: ["horn", "horns", "horned", "hornless"],
  tail: ["tail", "tails", "tailless"],
  eyes: ["eye", "eyes", "eyed"],
  ears: ["ear", "ears", "eared"],
  hair: ["hair", "haired", "bald", "beard", "bearded"],
  build: ["build", "built", "stocky", "slender", "slim", "muscular", "lean", "thin", "heavyset"],
  height: ["tall", "height", "tiny", "feet tall", "ft tall"],
  face: ["face", "faced", "snout", "muzzle"],
  wings: ["wing", "wings", "winged", "wingless"],
  scales: ["scale", "scales", "scaled", "scaly"],
  fur: ["fur", "furred", "furry", "pelt"],
  feathers: ["feather", "feathers", "feathered", "plumage"],
  beak: ["beak", "beaked"],
  shell: ["shell", "shelled"],
  legs: ["leg", "legs", "hooves", "hoofed"],
  arms: ["arm", "arms"],
  body: ["body"],
  glow: ["glow", "glows", "glowing"],
  teeth: ["teeth", "tusks", "tusked", "fangs"],
  head: ["head", "heads", "headed"],
};

const L = (name: string, words: string[], traits: Trait[]): Look => ({ name, words, traits });

/** Species and well-known creatures, most specific names first where names overlap. */
export const KNOWN_LOOKS: Look[] = [
  // Player species
  L("Tiefling", ["tiefling", "tieflings"], [["skin", "red skin (sometimes deep purple or blue)"], ["horns", "two large curved horns from the forehead"], ["tail", "a long thin tail"], ["eyes", "solid-colour eyes with no visible whites, often gold or red"], ["teeth", "slightly sharp canine teeth"]]),
  L("Dragonborn", ["dragonborn"], [["head", "a dragon-like head with a snout and no hair"], ["scales", "scales over the whole body in one dragon colour (red, blue, brass, bronze, gold, silver…)"], ["build", "tall and broad, powerful build"], ["tail", "no tail"], ["wings", "no wings"]]),
  L("Aasimar", ["aasimar"], [["eyes", "luminous pale eyes"], ["glow", "a faint radiant glow about the skin or a soft halo"], ["face", "striking, serene features"]]),
  L("Goliath", ["goliath", "goliaths"], [["height", "very tall, 7 to 8 feet"], ["build", "massively muscled"], ["skin", "grey, stone-like skin with darker mottled patches"], ["hair", "usually bald"]]),
  L("Half-orc", ["half-orc", "half orc", "half-orcs"], [["skin", "greyish-green skin"], ["teeth", "small tusks jutting from the lower jaw"], ["build", "tall and heavily muscled"], ["face", "a heavy brow and broad nose"]]),
  L("Orc", ["orc", "orcs"], [["skin", "grey-green skin"], ["teeth", "prominent tusks jutting from the lower jaw"], ["build", "tall, broad and heavily muscled"], ["face", "a heavy brow, broad flat nose"], ["ears", "slightly pointed ears"]]),
  L("Half-elf", ["half-elf", "half elf", "half-elves"], [["ears", "slightly pointed ears"], ["face", "fine features, part human, part elf"]]),
  L("Drow", ["drow", "dark elf", "dark elves"], [["skin", "dark grey to obsidian-black skin"], ["hair", "white or silver hair"], ["eyes", "pale red or lilac eyes"], ["ears", "long pointed ears"], ["build", "slender"]]),
  L("Sea elf", ["sea elf", "sea elves"], [["skin", "skin with a blue-green sheen"], ["ears", "long pointed ears"], ["hair", "hair like kelp, green or deep blue"]]),
  L("Elf", ["elf", "elves", "elven", "high elf", "wood elf", "eladrin"], [["ears", "long pointed ears"], ["build", "tall and slender, graceful"], ["face", "fine, angular, ageless features with no facial hair"]]),
  L("Duergar", ["duergar"], [["skin", "ash-grey skin"], ["hair", "bald, men with white beards"], ["build", "short, stocky dwarf build"], ["eyes", "dark, sunken eyes"]]),
  L("Dwarf", ["dwarf", "dwarves", "dwarven"], [["height", "short, about 4 to 5 feet"], ["build", "stocky and broad-shouldered, thick limbs"], ["hair", "a long thick beard (often braided) on men, thick braided hair"], ["face", "a broad nose and strong brow"]]),
  L("Svirfneblin", ["svirfneblin", "deep gnome", "deep gnomes"], [["skin", "stone-grey skin"], ["hair", "bald men, short hair on women"], ["height", "very small, about 3 feet"]]),
  L("Gnome", ["gnome", "gnomes"], [["height", "very small, about 3 to 3.5 feet"], ["face", "a large nose, big bright eyes and an expressive face"], ["hair", "wild or tufted hair"]]),
  L("Halfling", ["halfling", "halflings", "hobbit"], [["height", "small, about 3 feet, child-sized but adult proportions"], ["build", "round-cheeked, sturdy"], ["legs", "bare, large furry-topped feet often"], ["hair", "curly hair"]]),
  L("Genasi (fire)", ["fire genasi"], [["skin", "charcoal or red skin with ember-like cracks"], ["hair", "hair of flickering flame"], ["glow", "a warm inner glow"]]),
  L("Genasi (water)", ["water genasi"], [["skin", "blue-green skin that looks damp"], ["hair", "hair that drifts as if underwater"]]),
  L("Genasi (air)", ["air genasi"], [["skin", "pale blue or grey skin"], ["hair", "hair that stirs in a breeze that isn't there"]]),
  L("Genasi (earth)", ["earth genasi"], [["skin", "skin like stone or soil, with cracks or crystals"], ["hair", "hair like fine stone or dust"]]),
  L("Tabaxi", ["tabaxi"], [["face", "a cat's head and face"], ["fur", "spotted or striped fur all over"], ["tail", "a long cat tail"], ["eyes", "cat eyes with slit pupils"], ["build", "lithe"]]),
  L("Leonin", ["leonin"], [["face", "a lion's head"], ["hair", "a full mane"], ["fur", "golden fur"], ["tail", "a lion's tail"]]),
  L("Kenku", ["kenku"], [["head", "a crow-like head and beak"], ["feathers", "black feathers"], ["arms", "no wings, feathered arms with clawed hands"]]),
  L("Aarakocra", ["aarakocra"], [["head", "a bird head with a sharp beak"], ["wings", "large feathered wings"], ["legs", "taloned feet"]]),
  L("Owlin", ["owlin"], [["face", "an owl's face with huge round eyes"], ["feathers", "soft feathers"], ["wings", "feathered wings on the arms"]]),
  L("Harengon", ["harengon"], [["face", "a rabbit's face"], ["ears", "long rabbit ears"], ["legs", "long hind legs and big feet"], ["fur", "soft fur"]]),
  L("Tortle", ["tortle", "tortles"], [["shell", "a large turtle shell on the back and a plated front"], ["skin", "leathery green-brown skin"], ["face", "a turtle's beaked face"]]),
  L("Lizardfolk", ["lizardfolk", "lizardman", "lizardmen"], [["head", "a lizard head with a long snout"], ["scales", "green or brown scales"], ["tail", "a thick tail"]]),
  L("Triton", ["triton", "tritons"], [["skin", "silvery-blue or sea-green skin"], ["legs", "webbed hands and feet"], ["hair", "deep blue or green hair"]]),
  L("Firbolg", ["firbolg", "firbolgs"], [["height", "tall, 7 to 8 feet"], ["skin", "bluish or grey-pink skin"], ["face", "a broad cow-like nose and large ears"], ["build", "big and gentle"]]),
  L("Warforged", ["warforged"], [["body", "a constructed body of wood and metal plates"], ["face", "a mask-like face with glowing eyes"], ["hair", "no hair"]]),
  L("Changeling", ["changeling", "changelings"], [["skin", "pale grey, almost colourless skin"], ["eyes", "pale, colourless eyes"], ["hair", "thin white hair"]]),
  L("Yuan-ti", ["yuan-ti", "yuan ti"], [["eyes", "snake eyes with slit pupils"], ["scales", "patches of snake scales"], ["teeth", "a forked tongue and fangs"]]),
  L("Githyanki", ["githyanki"], [["skin", "yellowish or mottled green skin"], ["face", "gaunt, with a flat nose"], ["ears", "pointed swept-back ears"], ["eyes", "small dark eyes"]]),
  L("Githzerai", ["githzerai"], [["skin", "yellowish skin"], ["build", "lean, ascetic"], ["face", "gaunt, flat-nosed"]]),
  L("Satyr", ["satyr", "satyrs", "faun"], [["legs", "goat legs with hooves"], ["horns", "small curling ram horns"], ["fur", "furred lower body"]]),
  L("Centaur", ["centaur", "centaurs"], [["body", "a human upper body on a horse's body"], ["legs", "four horse legs with hooves"], ["tail", "a horse tail"]]),
  L("Minotaur", ["minotaur", "minotaurs"], [["head", "a bull's head"], ["horns", "large bull horns"], ["build", "huge and muscular"], ["legs", "hooves"]]),
  L("Fairy", ["fairy", "fairies", "pixie", "sprite"], [["height", "tiny"], ["wings", "insect-like translucent wings"], ["ears", "pointed ears"]]),
  L("Goblin", ["goblin", "goblins"], [["height", "small, about 3 to 4 feet"], ["skin", "green, yellow or grey skin"], ["ears", "large pointed ears"], ["face", "a wide mouth and sharp teeth, flat nose"]]),
  L("Hobgoblin", ["hobgoblin", "hobgoblins"], [["skin", "red-orange or grey skin"], ["build", "human-sized, disciplined military bearing"], ["face", "a flat face, sharp teeth"], ["ears", "pointed ears"]]),
  L("Bugbear", ["bugbear", "bugbears"], [["height", "tall, about 7 feet"], ["fur", "coarse brown fur"], ["face", "a bear-like nose and long ears"], ["arms", "long arms"]]),
  L("Kobold", ["kobold", "kobolds"], [["height", "small, about 2 to 3 feet"], ["head", "a small dragon-like head"], ["scales", "red, brown or black scales"], ["tail", "a thin tail"]]),
  L("Gnoll", ["gnoll", "gnolls"], [["head", "a hyena's head"], ["fur", "spotted mangy fur"], ["build", "tall, lanky"]]),
  // Monsters
  L("Red dragon", ["red dragon"], [["scales", "crimson scales"], ["horns", "swept-back horns"], ["wings", "huge bat-like wings"], ["tail", "a long tail"]]),
  L("Blue dragon", ["blue dragon"], [["scales", "sapphire-blue scales"], ["horns", "a single large horn on the snout"], ["wings", "huge bat-like wings"]]),
  L("Green dragon", ["green dragon"], [["scales", "green scales"], ["head", "a frilled crest along the head and spine"], ["wings", "huge bat-like wings"]]),
  L("Black dragon", ["black dragon"], [["scales", "glossy black scales"], ["horns", "forward-curving horns"], ["face", "a skull-like face"], ["wings", "huge bat-like wings"]]),
  L("White dragon", ["white dragon"], [["scales", "white, icy scales"], ["head", "a crested head"], ["wings", "huge bat-like wings"]]),
  L("Gold dragon", ["gold dragon"], [["scales", "gleaming gold scales"], ["face", "whisker-like tendrils"], ["wings", "wings that run the length of the body"]]),
  L("Silver dragon", ["silver dragon"], [["scales", "bright silver scales"], ["head", "a frill from head to tail"], ["wings", "huge feathered-edged wings"]]),
  L("Bronze dragon", ["bronze dragon"], [["scales", "bronze scales"], ["head", "a ridged frill"], ["wings", "huge wings"]]),
  L("Copper dragon", ["copper dragon"], [["scales", "copper scales"], ["horns", "long segmented horns"], ["wings", "huge wings"]]),
  L("Brass dragon", ["brass dragon"], [["scales", "brass scales"], ["head", "a large spade-shaped head plate"], ["wings", "huge wings"]]),
  L("Dragon", ["dragon", "dragons", "wyrm"], [["scales", "armoured scales"], ["wings", "huge bat-like wings"], ["tail", "a long tail"], ["legs", "four clawed legs"], ["horns", "horns"]]),
  L("Wyvern", ["wyvern", "wyverns"], [["wings", "wings that are its front limbs"], ["legs", "two legs"], ["tail", "a tail ending in a venomous stinger"]]),
  L("Owlbear", ["owlbear", "owlbears"], [["head", "an owl's head and hooked beak"], ["body", "a bear's body"], ["fur", "fur blending into feathers at the head"]]),
  L("Beholder", ["beholder", "beholders"], [["body", "a floating round body with one huge central eye"], ["eyes", "ten eye-stalks on top"], ["teeth", "a wide toothy mouth"]]),
  L("Mind flayer", ["mind flayer", "mind flayers", "illithid", "illithids"], [["head", "an octopus-like head with four face tentacles"], ["skin", "slimy purple skin"], ["eyes", "white pupil-less eyes"], ["arms", "three-fingered hands"]]),
  L("Gelatinous cube", ["gelatinous cube"], [["body", "a clear, wobbling cube of jelly with things floating inside"]]),
  L("Mimic", ["mimic", "mimics"], [["body", "a treasure chest with a toothy maw and a long tongue"]]),
  L("Lich", ["lich", "liches"], [["face", "a skeletal face"], ["eyes", "points of light in empty eye sockets"], ["skin", "dried skin stretched over bone"], ["body", "rich, decaying robes"]]),
  L("Vampire", ["vampire", "vampires"], [["skin", "deathly pale skin"], ["teeth", "fangs"], ["eyes", "red eyes"]]),
  L("Werewolf", ["werewolf", "werewolves"], [["head", "a wolf's head"], ["fur", "thick fur"], ["build", "a hunched, muscular half-wolf body"], ["tail", "a wolf tail"]]),
  L("Ghoul", ["ghoul", "ghouls"], [["skin", "grey, rotting skin"], ["teeth", "sharp teeth and a long tongue"], ["build", "gaunt and hunched"]]),
  L("Zombie", ["zombie", "zombies"], [["skin", "rotting, grey-green flesh"], ["eyes", "milky eyes"], ["body", "torn clothes"]]),
  L("Skeleton", ["skeleton", "skeletons"], [["body", "a walking skeleton of bare bone"], ["eyes", "empty eye sockets"]]),
  L("Ghost", ["ghost", "ghosts", "specter", "spectre", "wraith", "wraiths", "banshee"], [["body", "a translucent, floating spirit trailing into wisps"], ["glow", "a pale cold glow"]]),
  L("Troll", ["troll", "trolls"], [["skin", "rubbery green skin"], ["build", "very tall and gangly"], ["arms", "long arms with claws"], ["face", "a long drooping nose"]]),
  L("Ogre", ["ogre", "ogres"], [["height", "about 10 feet tall"], ["build", "huge, fat and muscular"], ["skin", "dull yellowish or brown skin"], ["face", "a brutish face"]]),
  L("Frost giant", ["frost giant", "frost giants"], [["skin", "pale blue-white skin"], ["hair", "ice-white hair and beard"], ["height", "about 21 feet tall"]]),
  L("Fire giant", ["fire giant", "fire giants"], [["skin", "coal-black skin"], ["hair", "flaming orange hair and beard"], ["height", "about 18 feet tall"]]),
  L("Hag", ["hag", "hags"], [["face", "a hideous old woman's face"], ["skin", "warty skin"], ["hair", "lank tangled hair"], ["arms", "long clawed fingers"]]),
  L("Medusa", ["medusa"], [["hair", "living snakes for hair"]]),
  L("Harpy", ["harpy", "harpies"], [["wings", "feathered vulture wings"], ["legs", "bird legs with talons"]]),
  L("Manticore", ["manticore", "manticores"], [["face", "a human-like face"], ["body", "a lion's body"], ["wings", "bat wings"], ["tail", "a tail of iron spikes"]]),
  L("Griffon", ["griffon", "griffin", "gryphon"], [["head", "an eagle's head and front half"], ["body", "a lion's hindquarters"], ["wings", "feathered wings"]]),
  L("Hydra", ["hydra", "hydras"], [["head", "many long-necked serpent heads"], ["scales", "scales"]]),
  L("Kraken", ["kraken"], [["body", "a colossal squid"], ["arms", "huge tentacles"]]),
  L("Imp", ["imp", "imps"], [["height", "tiny"], ["skin", "red skin"], ["wings", "bat wings"], ["tail", "a barbed tail"], ["horns", "small horns"]]),
  L("Demon", ["demon", "demons", "balor"], [["skin", "dark red or black skin"], ["horns", "horns"], ["wings", "bat-like wings"]]),
  L("Devil", ["devil", "devils", "pit fiend"], [["skin", "red skin"], ["horns", "horns"], ["wings", "bat-like wings"], ["tail", "a barbed tail"]]),
  L("Mermaid", ["merfolk", "mermaid", "mermaids", "merman", "mermen"], [["legs", "a fish tail instead of legs"], ["scales", "scales on the tail"]]),
  L("Sahuagin", ["sahuagin"], [["head", "a fish-like head with a fin crest"], ["scales", "green scales"], ["teeth", "shark teeth"]]),
  L("Treant", ["treant", "treants"], [["body", "a walking tree with a face in the bark"], ["arms", "branch arms"]]),
  L("Unicorn", ["unicorn", "unicorns"], [["horns", "a single spiral horn"], ["fur", "a white coat"]]),
  L("Displacer beast", ["displacer beast"], [["body", "a panther-like body"], ["fur", "blue-black fur"], ["legs", "six legs"], ["arms", "two tentacles from the shoulders"]]),
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (w: string) => new RegExp(`(^|[^a-z])${escape(w).replace(/[- ]/g, "[- ]")}(?![a-z])`, "i");

/** The known looks named in `text`, most specific first, a longer name hiding a shorter one ("sea elf" hides "elf"). */
export function lookNames(text: string): Look[] {
  const t = text.toLowerCase();
  const hits: { look: Look; start: number; end: number }[] = [];
  for (const look of KNOWN_LOOKS) {
    for (const w of look.words) {
      const m = wordRe(w).exec(t);
      if (!m) continue;
      const start = m.index + m[1].length;
      hits.push({ look, start, end: start + w.length });
    }
  }
  hits.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const taken: { start: number; end: number }[] = [];
  const out: Look[] = [];
  for (const h of hits) {
    if (taken.some((x) => h.start < x.end && x.start < h.end)) continue;
    taken.push(h);
    if (!out.includes(h.look)) out.push(h.look);
  }
  return out;
}

const mentions = (text: string, topic: LookTopic) => TOPIC_WORDS[topic].some((w) => wordRe(w).test(text));

export type KnownLook = { name: string; traits: string[] };

/**
 * The usual look of each species or creature `about` names, minus every trait whose part the DM
 * already described in `own` (their own words win). At most three, so it never crowds the DM's details.
 */
export function knownLooks(about: string, own = about, covered: ReadonlySet<LookTopic> = new Set()): KnownLook[] {
  return lookNames(about)
    .slice(0, 3)
    .map((l) => ({ name: l.name, traits: l.traits.filter(([topic]) => !covered.has(topic) && !mentions(own, topic)).map(([, t]) => t) }))
    .filter((l) => l.traits.length);
}

/** One sentence per look for a generator prompt: "Tiefling look: red skin, two large curved horns…". */
export function knownLookSentences(about: string, own = about, covered?: ReadonlySet<LookTopic>): string[] {
  return knownLooks(about, own, covered).map((l) => `${l.name} look: ${l.traits.join(", ")}.`);
}

/** Request fields that are about one part: filled in, they cover it even without naming it ("Long black braid" in Hair). */
const FIELD_TOPICS: Record<string, LookTopic[]> = {
  hair: ["hair"],
  face: ["face"],
  skin: ["skin", "scales", "fur", "feathers"],
  head: ["head", "face", "horns", "beak"],
  limbs: ["legs", "arms", "wings", "tail"],
};

/** The parts the DM's filled-in fields already describe. */
export function coveredTopics(answers: Record<string, string | undefined>): Set<LookTopic> {
  const out = new Set<LookTopic>();
  for (const [k, topics] of Object.entries(FIELD_TOPICS)) if (answers[k]?.trim()) topics.forEach((t) => out.add(t));
  return out;
}

/** What the request says, for the AI and the cache key: every answer except pictures and links. */
export function requestText(kind: string, a: Record<string, string | undefined>): string {
  const skip = new Set(["ref_pics", "refs", "level", "use", "print_scale"]);
  const lines = Object.entries(a)
    .filter(([k, v]) => !skip.has(k) && String(v ?? "").trim())
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v).trim().slice(0, 400)}`);
  return [`Kind: ${kind}`, ...lines].join("\n").slice(0, 3000);
}

/** The AI's answer as prompt sentences, trimmed. Pure. */
export function lookSentences(looks: { name: string; look: string }[]): string[] {
  return looks
    .map((l) => ({ name: l.name.replace(/\s+/g, " ").trim().slice(0, 40), look: l.look.replace(/\s+/g, " ").replace(/\.$/, "").trim().slice(0, 220) }))
    .filter((l) => l.name && l.look)
    .slice(0, 4)
    .map((l) => `${l.name[0].toUpperCase()}${l.name.slice(1)} look: ${l.look}.`);
}

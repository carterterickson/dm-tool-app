// The starter shelf: ready-made blocks anyone can copy into a world.
// Strong starts and quest templates are adapted from the Lazy GM's Resource Document by
// Michael E. Shea of SlyFlourish.com, CC BY 4.0 (credit line below and on the shelf).
// Monster names are from the SRD 5.1 / 5.2 (CC BY 4.0).

export const STARTER_CREDIT =
  "Includes material from the Lazy GM's Resource Document by Michael E. Shea of SlyFlourish.com, CC BY 4.0, and monster names from the SRD 5.1, CC BY 4.0.";
export const STARTER_CREDIT_URL = "https://slyflourish.com/lazy_gm_resource_document.html";

export type StarterBlock = {
  id: string;
  name: string;
  summary: string;
  type: string;
  variant: string;
  job: string;
  /** Where it fits: city, sewer, wilderness, underground or anywhere. */
  setting: string;
  /** Extra fields copied into the new block, e.g. monsters. */
  fields?: Record<string, string>;
};

type Row = [name: string, summary: string, type: string, variant: string, job: string, fields?: Record<string, string>];

const rows = (setting: string, prefix: string, list: Row[]): StarterBlock[] =>
  list.map(([name, summary, type, variant, job, fields], i) => ({ id: `starter-${prefix}-${i + 1}`, name, summary, type, variant, job, setting, fields }));

const STRONG_STARTS: StarterBlock[] = [
  ...rows("city", "city", [
    ["Bandits at the shop", "The characters interrupt bandits breaking into a shop.", "fight", "ambush", "hook", { foes: "4 × Bandit\n1 × Bandit Captain" }],
    ["Something in the sewer grate", "Something slithers out of a nearby sewer.", "fight", "ambush", "hook"],
    ["The offended lord", "A noble lord bumps into one of the characters and threatens to have them arrested.", "talk", "persuade", "hook"],
    ["A polite request for blood", "A group of cultists kindly ask for a sample of a character's blood.", "talk", "bargain", "hook", { foes: "5 × Cultist" }],
    ["Kill me in two days", "A hooded patron visits the characters, asking the characters to kill them in two days.", "talk", "bargain", "hook"],
    ["Riot cover", "A riot draws the local watch away, whereupon a squad of hired killers descends on the characters.", "fight", "ambush", "hook", { foes: "4 × Thug\n1 × Assassin" }],
    ["Drinks with the villain", "The campaign's main villain shows up and invites the characters for a drink.", "talk", "intrigue", "hook"],
    ["The explorer's map", "A scarred explorer offers to sell one of the characters a map to a site of a lost or stolen ancestral heirloom.", "talk", "bargain", "hook"],
    ["Golem on the loose", "A golem from a wizards' academy goes on a rampage.", "fight", "boss", "hook", { foes: "1 × Flesh Golem" }],
    ["The crown falls", "The local monarch is assassinated and a villain takes over the government.", "story moment", "loss", "hook"],
  ]),
  ...rows("sewer", "sewer", [
    ["Poison flood", "A flood of poisonous water flows past the characters' position.", "trap or hazard", "natural", "hook"],
    ["Into the sealed tunnels", "The sewer collapses into deeper tunnels sealed up for centuries.", "explore", "dungeon", "hook"],
    ["The wererat's offer", "A wererat approaches the characters, offering to sell valuable information.", "talk", "bargain", "hook"],
    ["Ghouls and the missing couple", "A pack of ghouls chase a young couple reported missing days ago.", "fight", "rescue", "hook", { foes: "3 × Ghoul" }],
    ["The giant crocodile", "A legendary giant crocodile stealthily stalks the characters.", "fight", "ambush", "hook", { foes: "1 × Giant Crocodile" }],
    ["The wraiths' dagger", "The characters find a powerful magical dagger sought by a guild of wraith assassins.", "story moment", "reveal", "hook", { foes: "2 × Wraith" }],
    ["Gas visions", "Swampy sewer gas gives one of the characters supernatural visions of the villain's master plan.", "story moment", "vision", "hook"],
    ["The mushroom farmer", "The characters meet an eccentric wizard farming mushrooms for spell components.", "talk", "bargain", "hook"],
    ["Temple of slimes", "A wall collapses, revealing a hidden temple of the god of slimes and oozes.", "explore", "ruin", "hook", { foes: "2 × Gray Ooze\n1 × Black Pudding" }],
    ["The great sluice", "A flood of water draws the characters into a dangerously large mechanical sluice system.", "trap or hazard", "room", "hook"],
  ]),
  ...rows("wilderness", "wild", [
    ["\"Hi!\"", "A nearby tree opens up, and a satyr steps through and says \"Hi!\"", "talk", "persuade", "hook"],
    ["The grieving werebear", "A rampaging werebear storms through the area, mistaking the characters for the hunters who killed their mate.", "fight", "boss", "hook", { foes: "1 × Werebear" }],
    ["Alien stars", "Night falls, revealing an alien starscape above.", "explore", "wonder", "hook"],
    ["The antlered reaper", "The characters see a tall humanoid with antlers stalking from the shadows, carrying a large scythe in one hand and three humanoid heads in the other.", "chase", "flee", "hook"],
    ["The elf king wakes", "The ground suddenly churns, bringing the body of a long-lost elf king to the surface. The king's eyes open.", "story moment", "reunion", "hook"],
    ["Skeletal pixies", "The characters stumble upon a nest of skeletal pixies surrounding a desecrated fey gate.", "fight", "waves", "hook"],
    ["The golden stag", "A golden-antlered stag leaps into the characters' camp and asks to be defended from the hunters chasing it.", "fight", "hold the line", "hook", { foes: "6 × Scout" }],
    ["Candy at the cottage", "An old woman greets the characters, offering them candy and baked treats if they will come to her nearby cottage.", "talk", "con", "hook", { foes: "1 × Green Hag" }],
    ["The hanged man's plea", "A skeleton hanging from a tree begs the characters to right the wrong it committed while alive.", "talk", "persuade", "hook"],
    ["Sinkhole tombs", "A sinkhole opens up, revealing the tunnels of long-forgotten burial chambers.", "explore", "dungeon", "hook"],
  ]),
  ...rows("underground", "under", [
    ["A favor from the mist", "A vampire appears from a sudden rise of mist, introduces herself, and asks the characters for a favor.", "talk", "bargain", "hook"],
    ["The whispering statue", "An ancient statue turns its head toward the characters and whispers a valuable secret.", "story moment", "reveal", "hook"],
    ["The floor gives way", "The floor collapses, revealing even deeper tunnels long forgotten.", "trap or hazard", "natural", "hook"],
    ["The obsidian gate", "Through a cracked wall, the characters spot a gateway flanked by two huge obsidian statues, and featuring a set of stairs leading down.", "explore", "dungeon", "hook"],
    ["Auntie Chiptooth's favor", "The characters come across two bands of goblins fighting each other for the favor of a hag named Auntie Chiptooth.", "talk", "intrigue", "hook", { foes: "4 × Goblin\n4 × Goblin" }],
    ["The eye in the wall", "An eyestalk swells out from an oozy patch on the wall, beholds the characters, and then disappears back into the wall.", "story moment", "vision", "hook"],
    ["The wounded knight", "A wounded knight collapses near the characters, begging them to find her lost love before she dies.", "story moment", "loss", "hook"],
    ["The infernal prophecy", "The ground cracks open and a pillar of chipped obsidian juts out, projecting a prophecy in red Infernal glyphs on the walls of the chamber.", "puzzle", "cipher", "hook"],
    ["Stars in the well", "Stars swim in a moonlit well, then rise up to reveal themselves as will-o'-wisps.", "fight", "ambush", "hook", { foes: "3 × Will-o'-Wisp" }],
    ["The spectral hound", "A spectral hound guides the characters to the camp of a reclusive mage.", "travel", "trek", "hook"],
  ]),
];

const QUESTS: StarterBlock[] = rows("anywhere", "quest", [
  ["Kill the boss", "Hunt down a monster or villain in their lair and end their threat for good. Lieutenants or minions may guard them.", "fight", "boss", "showdown"],
  ["Find something", "Find an item, by theft or by searching a dangerous place. A boss may guard it; it might open a portal, lift a curse or more. Variant: return an object instead.", "explore", "dungeon", "obstacle"],
  ["Rescue someone", "Get to a captured spy, a wayward prince or a missing child and bring them back. Variant: escort someone, defending them every step.", "fight", "rescue", "showdown"],
  ["Kill the lieutenants", "Hunt down several sub-bosses, eliminating, capturing or turning them. Enough of them down leads to the boss.", "fight", "boss", "obstacle"],
  ["Destroy something", "Enter a hostile place to destroy an evil obelisk, a ritual's catalyst or a weapon of great power.", "explore", "dungeon", "showdown"],
  ["Steal something", "Plan, then pull off the heist. Fail forward so one bad check doesn't sink the plan, and give the place several ways in and out.", "heist or sneak", "steal", "obstacle"],
  ["Clear the dangers", "Explore a whole hostile place and clear it: a dwarf clan's mine, a haunted keep.", "explore", "dungeon", "obstacle"],
  ["Collect the keys", "Race a rival group for a majority of the keys: three of five, four of seven.", "chase", "race", "obstacle"],
  ["Defend a location", "Shore up the defenses, place the allies, then hold. Keep the big battle off-screen and the spotlight on the characters.", "fight", "hold the line", "showdown"],
  ["End the ritual", "Disrupt the ritual's parts, such as glyph-marked pillars or tainted pools, before the gate opens or the fiend arrives. Variant: protect a ritual instead.", "trap or hazard", "countdown", "showdown"],
]);

export const STARTER_BLOCKS: StarterBlock[] = [...STRONG_STARTS, ...QUESTS];

export function starterBlock(id: string): StarterBlock | undefined {
  return STARTER_BLOCKS.find((b) => b.id === id);
}

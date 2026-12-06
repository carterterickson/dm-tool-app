// Random pitch and campaign name for the setup wizard (note on #232). Pure: pass the
// random function, so tests can pin it. Original word lists, no published settings.

type Rand = () => number;
const pick = <T,>(list: readonly T[], rand: Rand): T => list[Math.floor(rand() * list.length) % list.length];

const WHO = ["Smugglers", "Exiled knights", "Debt-ridden sellswords", "Grave robbers", "A troupe of actors", "Lighthouse keepers", "Runaway acolytes", "Bounty hunters", "Salvage divers", "Border wardens"];
const WHERE = ["a drowning port city", "a city built on a sleeping titan", "the last dry valley", "a frozen trade road", "a cursed vineyard", "a mountain monastery", "a floating market", "a forest that moves at night", "a mining town under a red moon", "a dead god's island"];
const DISCOVER = ["uncover who is selling the tides", "learn the mayor has been dead for a year", "find the bells that ring before every murder", "carry a secret every faction would kill for", "must choose which heir to crown", "chase a thief who steals memories", "race a plague of silence", "wake something the old church buried", "learn the sun rises a minute later each day", "hold the gate while the city decides who to betray"];

/** One sentence the players will remember: who, where, and what goes wrong. */
export function randomPitch(rand: Rand = Math.random): string {
  return `${pick(WHO, rand)} in ${pick(WHERE, rand)} ${pick(DISCOVER, rand)}.`;
}

const ADJ = ["Drowned", "Hollow", "Silent", "Ashen", "Broken", "Gilded", "Last", "Sunken", "Burning", "Forgotten", "Iron", "Pale"];
const NOUN = ["Crown", "Bell", "Lantern", "Tide", "Gate", "Saint", "Harvest", "Throne", "Road", "Choir", "Mirror", "Oath"];
const PLACE = ["the Brackenmoor", "Greyfall", "the Ninefold Reach", "Hollowmere", "the Ember Coast", "Duskwater", "the Shattered Vale", "Lowmarch"];

/**
 * A campaign title. Words from the pitch are used when they fit ("lantern", "tide"),
 * so the name follows the campaign instead of being pure noise.
 */
export function randomName(pitch = "", rand: Rand = Math.random): string {
  const words: string[] = pitch.toLowerCase().match(/[a-z]+/g) ?? [];
  const fromPitch = NOUN.filter((n) => words.includes(n.toLowerCase()) || words.includes(`${n.toLowerCase()}s`));
  const noun = fromPitch.length && rand() < 0.7 ? pick(fromPitch, rand) : pick(NOUN, rand);
  const forms = [
    () => `The ${pick(ADJ, rand)} ${noun}`,
    () => `${noun}s of ${pick(PLACE, rand)}`,
    () => `The ${noun} of ${pick(PLACE, rand)}`,
    () => `${pick(ADJ, rand)} ${noun}s`,
  ];
  return pick(forms, rand)();
}

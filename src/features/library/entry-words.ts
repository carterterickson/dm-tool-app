// Words in the names of SRD 5.2.1 and SRD 5.1 traits and actions (CC-BY-4.0), used to spot an
// OCR-damaged entry name ("Hlumination" for "Illumination").
export const ENTRY_WORDS = new Set(
  `
abduct aberrant absorption abyssal acid action adhesive advantage
aggressive agile agility air ambusher amorphous amphibious
amphibiousness ancestry and angelic animate antennae antimagic
appearance aquatic arcane assassinate attach attack aura authority
aversion awareness baleful banish barbed bark bash battleaxe beak beaks
beard beast beasts beguile bellow berserk bite bites blade bladed
blasphemous blazing blind blinding blood bloodied blurred body bolt
bond bone boom boulder bound brave breath breathing brute bubble burden
burn burning burst cacophony camouflage cantrip carapace cast catching
celestial chain chains change channel charge charged charging charm
children chill chomp claw claws climb cloaked cloud club cold command
commanding compression confer conjure connection constrict consume
corrode corrosive corrupting coven create crossbow crush cube cudgel
cunning cursed dagger damage dark darkness dart dash deadly death
deathless deathly defiance deflect demise demonic destroy detect devil
devilish devotion diabolical disrupt dissolving divine dominate
draconic dragon drain draining dread dreadful duergar dust earth
echolocation eldritch elemental eminence enchanting energy engulf
enlarge enslave entangling enthralling ephemeral escape ethereal
etherealness evasion exalted false faultless fear fetid fey fiendish
fiery fire first fist flame flight fling flyby flying footed
forbiddance force foreleg fork form fortitude freedom freeze freezing
frenzy frightening frightful frost fury gale gaze gibbering giggling
glaive glare glide gnome gore gouge grab grapple grappler grasping
grave great greataxe greatclub greater greatsword ground guiding hag
hail hair hammer hand handaxe hands harpoon haste hasten haunting
headed heads heal healing hearing heart heat heated heavy hellfire
hellish hide hold holy hooves horn horns horrific horrifying horror
hurl ice ignited illumination illusory immunity immutable incorporeal
incubus infernal ingenuity ink innate inscrutable insects intoxicating
invasion invisibility invisible iron items jaunt javelin jolt jumper
keen kiss labyrinthine lash launch leadership leap legendary life light
lightning limbs limited loathsome longbow longsword luring mace magic
martial mask maul memories metal miasma mimicry mind missile misty moan
mockery monster morningstar move movement mucous mucus multiattack
multiple necrotic needle negative night nightmare nimble nimbus noxious
ocean of onslaught ooze or origin pack pact panache paralyzing parry
passage petrifying phantasms pick pike pincer pistol plants poison
poisoned poisonous possession pounce presence probing proboscis
protection protective prowl pseudopod psychic pummel pursuit
quarterstaff queen quick radiant rake ram rampage rapier rays reactive
read recall reckless redirect reel reflective reflexive regeneration
regrowth rejuvenation relentless rend rending repulsion resilience
resistance restless restoration riposte ritual roar rock rope rotting
running rust sand sands scare scent scimitar scorching scratch screech
searing second self sense senses sensitivity shadow shaking shape
shapechanger shark shield shielded shift shimmering shock shortbow
shortsword shred shriek sickle siege sight slam slash slaying sleep
slime sling slow slowing smell smother snake sneak snow song sonic soul
spawn speak spear specter spell spellcasting spider spike spiked spirit
spiritual spit spittle split spores spray staff stake standing
steadfast stealth steam stench step sting stinger stomp stone storing
storm strand strength stride strike stunning succubus sunlight sure
surprise susceptibility swallow swarm swipe swoop sword tactics tail
talons telepathic telepathy teleport tendril tendrils tentacle
tentacles the third thorn thoughts throes throw thunderbolt thunderclap
thundercloud thunderous toss touch toxic tracker training trample
trampling transfer transparent trash treasure tree trees troll tunneler
turn tusk tusks two umbral unarmed undead underwater unnerving
unsettling vampire vampiric vanish variable verdant vile vine visage
vortex wakeful walk walker wall war warhammer water weakening weakness
weaknesses weapon weapons web weight whelm whip whirlwind wind wing
wishes wisp with withering word world years
`
    .split(/\s+/)
    .filter(Boolean),
);

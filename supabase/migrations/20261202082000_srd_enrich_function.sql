-- The SRD loader (supabase/seed/srd_2024.sql) replaces each creature's whole `data`, which
-- would erase the initiative and legendary-use backfill from 20261202080000/081000, and on a
-- fresh database those migrations run before the seed and update nothing. So the backfill
-- lives in one function that the seed calls after every load. Same checks as before:
-- initiative only where Open5e's DEX matches ours and fits DEX + 0/PB/2xPB (Archmage +7 by
-- hand); legendary uses 3, or 3 (4 in Lair) with lair XP. Existing values are kept.
create or replace function public.srd_enrich()
returns void
language sql
set search_path = ''
as $fn$
with src(slug, init, dex) as (
  values
    ('aboleth',7,9),('adult-black-dragon',12,14),('adult-blue-dragon',10,10),('adult-brass-dragon',10,10),('adult-bronze-dragon',10,10),('adult-copper-dragon',11,12),
    ('adult-gold-dragon',14,14),('adult-green-dragon',11,12),('adult-red-dragon',12,10),('adult-silver-dragon',10,10),('adult-white-dragon',10,10),('air-elemental',5,20),
    ('allosaurus',1,13),('ancient-black-dragon',16,14),('ancient-blue-dragon',14,10),('ancient-brass-dragon',12,10),('ancient-bronze-dragon',14,10),('ancient-copper-dragon',15,12),
    ('ancient-gold-dragon',16,14),('ancient-green-dragon',15,12),('ancient-red-dragon',14,10),('ancient-silver-dragon',14,10),('ancient-white-dragon',12,10),('animated-armor',2,11),
    ('animated-flying-sword',4,15),('animated-rug-of-smothering',4,14),('ankheg',0,11),('ankylosaurus',0,11),('ape',2,14),('archelon',3,16),
    ('archmage',7,14),('assassin',10,18),('awakened-shrub',-1,8),('awakened-tree',-2,6),('axe-beak',1,12),('azer-sentinel',1,12),
    ('baboon',2,14),('badger',0,11),('balor',14,15),('bandit',1,12),('bandit-captain',3,16),('barbed-devil',3,17),
    ('basilisk',-1,8),('bat',2,15),('bearded-devil',2,15),('behir',3,16),('berserker',1,12),('black-bear',1,12),
    ('black-dragon-wyrmling',4,14),('black-pudding',-3,5),('blink-dog',3,17),('blood-hawk',2,14),('blue-dragon-wyrmling',2,10),('boar',0,11),
    ('bone-devil',7,16),('brass-dragon-wyrmling',2,10),('bronze-dragon-wyrmling',2,10),('brown-bear',1,12),('bugbear-stalker',2,14),('bugbear-warrior',2,14),
    ('bulette',0,11),('camel',-1,8),('cat',2,15),('centaur-trooper',2,14),('chain-devil',5,15),('chimera',0,11),
    ('chuul',0,10),('clay-golem',3,9),('cloaker',5,15),('cloud-giant',4,10),('cockatrice',1,12),('commoner',0,10),
    ('constrictor-snake',2,14),('copper-dragon-wyrmling',3,12),('couatl',5,20),('crab',0,11),('crocodile',0,10),('cultist',1,12),
    ('cultist-fanatic',2,14),('darkmantle',3,12),('death-dog',2,14),('deer',3,16),('deva',4,18),('dire-wolf',2,15),
    ('djinni',2,15),('doppelganger',4,18),('draft-horse',0,10),('dragon-turtle',6,10),('dretch',0,11),('drider',4,19),
    ('druid',1,12),('dryad',1,12),('dust-mephit',2,14),('eagle',2,15),('earth-elemental',-1,8),('efreeti',1,12),
    ('elephant',-1,9),('elk',0,10),('erinyes',7,16),('ettercap',2,15),('ettin',-1,8),('fire-elemental',3,17),
    ('fire-giant',3,9),('flesh-golem',-1,9),('flying-snake',2,15),('frog',1,13),('frost-giant',2,9),('gargoyle',2,11),
    ('gelatinous-cube',-4,3),('ghast',3,17),('ghost',1,13),('ghoul',2,15),('giant-ape',5,14),('giant-badger',0,10),
    ('giant-bat',3,16),('giant-boar',0,10),('giant-centipede',2,14),('giant-constrictor-snake',2,14),('giant-crab',1,13),('giant-crocodile',-1,9),
    ('giant-eagle',3,17),('giant-elk',6,18),('giant-fire-beetle',0,10),('giant-fly',1,13),('giant-frog',1,13),('giant-goat',1,13),
    ('giant-hyena',2,14),('giant-lizard',1,12),('giant-octopus',1,13),('giant-owl',2,15),('giant-rat',3,16),('giant-scorpion',1,13),
    ('giant-seahorse',1,12),('giant-shark',3,11),('giant-spider',3,16),('giant-toad',1,13),('giant-venomous-snake',4,18),('giant-vulture',0,10),
    ('giant-wasp',2,14),('giant-weasel',3,17),('giant-wolf-spider',3,16),('gibbering-mouther',-1,8),('glabrezu',6,15),('gladiator',5,15),
    ('gnoll-warrior',1,12),('goat',0,10),('goblin-boss',2,15),('goblin-minion',2,15),('goblin-warrior',2,15),('gold-dragon-wyrmling',4,14),
    ('gorgon',0,11),('gray-ooze',-2,6),('green-dragon-wyrmling',3,12),('green-hag',1,12),('grick',2,14),('griffon',2,15),
    ('grimlock',1,12),('guard',1,12),('guard-captain',4,14),('guardian-naga',4,18),('half-dragon',5,14),('harpy',1,13),
    ('hawk',3,16),('hell-hound',1,12),('hezrou',6,17),('hill-giant',2,8),('hippogriff',1,13),('hippopotamus',-2,7),
    ('hobgoblin-captain',4,14),('hobgoblin-warrior',3,12),('homunculus',2,15),('horned-devil',7,17),('hunter-shark',2,14),('hydra',4,12),
    ('hyena',1,13),('ice-devil',7,14),('ice-mephit',1,13),('imp',3,17),('incubus',3,17),('invisible-stalker',7,19),
    ('iron-golem',9,9),('jackal',2,15),('killer-whale',2,14),('knight',0,11),('kobold-warrior',2,15),('kraken',14,11),
    ('lamia',1,13),('lemure',-3,5),('lich',17,16),('lion',2,15),('lizard',0,11),('mage',2,14),
    ('magma-mephit',1,12),('magmin',2,15),('mammoth',2,9),('manticore',3,16),('marilith',10,20),('mastiff',2,14),
    ('medusa',6,17),('merfolk-skirmisher',1,13),('merrow',2,15),('mimic',3,12),('minotaur-skeleton',0,11),('minotaur-of-baphomet',0,11),
    ('mule',0,10),('mummy',-1,8),('mummy-lord',10,10),('nalfeshnee',5,10),('night-hag',5,15),('nightmare',2,15),
    ('noble',1,12),('ochre-jelly',-2,6),('octopus',2,15),('ogre',-1,8),('ogre-zombie',-2,6),('oni',0,11),
    ('otyugh',0,11),('owl',1,13),('owlbear',1,12),('panther',3,16),('pegasus',2,15),('phase-spider',3,16),
    ('piranha',3,16),('pirate',5,16),('pirate-captain',7,18),('pit-fiend',14,14),('planetar',10,20),('plesiosaurus',2,15),
    ('polar-bear',2,14),('pony',0,10),('priest',0,10),('priest-acolyte',0,10),('pseudodragon',2,15),('pteranodon',2,15),
    ('purple-worm',3,7),('quasit',3,17),('rakshasa',8,17),('rat',0,11),('raven',2,14),('red-dragon-wyrmling',2,10),
    ('reef-shark',2,15),('remorhaz',5,13),('rhinoceros',-1,8),('riding-horse',1,13),('roc',8,10),('roper',5,8),
    ('rust-monster',1,12),('saber-toothed-tiger',3,17),('sahuagin-warrior',0,11),('salamander',2,14),('satyr',3,16),('scorpion',0,11),
    ('scout',2,14),('sea-hag',1,13),('seahorse',1,12),('shadow',2,14),('shambling-mound',-1,8),('shield-guardian',-1,8),
    ('shrieker-fungus',-5,1),('silver-dragon-wyrmling',2,10),('skeleton',3,16),('solar',20,22),('specter',2,14),('sphinx-of-lore',10,15),
    ('sphinx-of-valor',12,10),('sphinx-of-wonder',3,17),('spider',2,14),('spirit-naga',3,17),('sprite',4,18),('spy',4,15),
    ('steam-mephit',0,11),('stirge',3,16),('stone-giant',5,15),('stone-golem',3,9),('storm-giant',7,14),('succubus',3,17),
    ('swarm-of-bats',2,15),('swarm-of-crawling-claws',2,14),('swarm-of-insects',1,13),('swarm-of-piranhas',3,16),('swarm-of-rats',0,11),('swarm-of-ravens',2,14),
    ('swarm-of-venomous-snakes',4,18),('tarrasque',18,11),('tiger',3,16),('tough',1,12),('tough-boss',2,14),('treant',3,8),
    ('triceratops',-1,9),('troll',1,13),('troll-limb',1,12),('tyrannosaurus-rex',3,10),('unicorn',8,14),('vampire',14,18),
    ('vampire-familiar',5,16),('vampire-spawn',3,16),('venomous-snake',2,15),('violet-fungus',-5,1),('vrock',2,15),('vulture',0,10),
    ('warhorse',1,12),('warhorse-skeleton',1,12),('warrior-infantry',0,11),('warrior-veteran',3,13),('water-elemental',2,14),('weasel',3,16),
    ('werebear',3,10),('wereboar',2,10),('wererat',3,16),('weretiger',2,15),('werewolf',4,14),('white-dragon-wyrmling',2,10),
    ('wight',4,14),('will-o-wisp',9,28),('winter-wolf',1,13),('wolf',2,15),('worg',1,13),('wraith',3,16),
    ('wyvern',0,10),('xorn',0,10),('young-black-dragon',5,14),('young-blue-dragon',4,10),('young-brass-dragon',3,10),('young-bronze-dragon',3,10),
    ('young-copper-dragon',4,12),('young-gold-dragon',6,14),('young-green-dragon',4,12),('young-red-dragon',4,10),('young-silver-dragon',4,10),('young-white-dragon',3,10),
    ('zombie',-2,6)
),
srd as (
  select e.id, e.data, s.slug, s.init,
    floor(((e.data->>'dexterity')::int - 10) / 2.0)::int as dex_mod,
    (e.data->>'proficiency_bonus')::int as pb
  from public.compendium_entries e
  join public.content_sources c on c.id = e.source_id and c.kind = 'srd'
  -- Shape-changers ("Vampire, Bat Form") share one block, so one initiative.
  join src s on s.slug = case when e.name like '%,%' then split_part(e.slug, '-', 1) else e.slug end
    and s.dex = (e.data->>'dexterity')::int
  where e.kind = 'creature'
    and (e.data->'initiative' is null or e.data->'initiative' = 'null'::jsonb)
)
update public.compendium_entries e
set data = e.data || jsonb_build_object(
  'initiative', jsonb_build_object('modifier', srd.init, 'score', 10 + srd.init))
from srd
where e.id = srd.id
  and srd.init - srd.dex_mod in (0, srd.pb, 2 * srd.pb);

with leg as (
  select e.id,
    e.data->>'xp_in_lair' is not null as has_lair,
    case
      when e.name ilike '%dragon%' then 'dragon'
      when e.name ilike 'mummy lord' then 'mummy'
      when e.name ilike 'sphinx%' then 'sphinx'
      when e.name ilike 'vampire%' then 'vampire'
      else lower(e.name)
    end as noun
  from public.compendium_entries e
  join public.content_sources c on c.id = e.source_id and c.kind = 'srd'
  where e.kind = 'creature'
    and jsonb_array_length(coalesce(e.data->'legendary_actions', '[]'::jsonb)) > 0
    and coalesce(e.data->>'legendary_actions_intro', '') = ''
)
update public.compendium_entries e
set data = e.data || jsonb_build_object('legendary_actions_intro',
  'Legendary Action Uses: ' ||
  case when leg.has_lair then '3 (4 in Lair)' else '3' end ||
  '. Immediately after another creature’s turn, the ' || leg.noun ||
  ' can expend a use to take one of the following actions. The ' || leg.noun ||
  ' regains all expended uses at the start of each of its turns.')
from leg
where e.id = leg.id;

update public.compendium_entries e
set data = e.data || '{"initiative": {"modifier": 7, "score": 17}}'::jsonb
from public.content_sources c
where c.id = e.source_id and c.kind = 'srd' and e.kind = 'creature'
  and e.slug = 'archmage'
  and (e.data->'initiative' is null or e.data->'initiative' = 'null'::jsonb);
$fn$;

revoke all on function public.srd_enrich() from public, anon, authenticated;

select public.srd_enrich();

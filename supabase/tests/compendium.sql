-- Compendium test (F-12.01). Run after supabase/seed/srd_2024.sql. Rolls back; leaves no data.
-- Proves: SRD counts loaded, search finds the right things, SRD rows are read-only,
-- private imports (e.g. a DM's own books) are visible only to their owner, anon sees nothing.
-- Every "pass" must be true. (21 checks.)
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000c001', 'dm1@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000c002', 'dm2@test.local', 'authenticated', 'authenticated');

-- Counts (as the table owner) ---------------------------------------------------
insert into results select 'srd: 341 creatures', count(*) = 341 from public.compendium_entries where kind = 'creature' and owner_id is null;
insert into results select 'srd: 339 spells', count(*) = 339 from public.compendium_entries where kind = 'spell' and owner_id is null;
insert into results select 'srd: 262 magic items', count(*) = 262 from public.compendium_entries where kind = 'magic_item' and owner_id is null;
insert into results select 'srd: 15 conditions', count(*) = 15 from public.compendium_entries where kind = 'condition' and owner_id is null;
insert into results select 'srd: attribution present',
  coalesce((select attribution like '%SRD 5.2.1%Creative Commons Attribution 4.0%' from public.content_sources where key = 'srd-5.2.1'), false);
insert into results select 'srd: goblin summary',
  (select summary from public.compendium_entries where kind = 'creature' and slug = 'goblin-warrior' and owner_id is null) like 'Small fey, % · CR 1/4 (50 XP)';

-- As DM 1 ---------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c001","role":"authenticated"}', true);

insert into results select 'search "gob" finds a goblin first',
  (select name from public.search_compendium('gob') limit 1) ilike 'goblin%';
insert into results select 'search "fireball" exact match first',
  (select name from public.search_compendium('fireball') limit 1) = 'Fireball';
insert into results select 'search typo "firebal" still finds Fireball',
  exists (select 1 from public.search_compendium('firebal') where name = 'Fireball');
insert into results select 'search filters by kind',
  not exists (select 1 from public.search_compendium('fire', array['creature']) where kind <> 'creature');
insert into results select 'search "grappled" finds the condition',
  exists (select 1 from public.search_compendium('grappled', array['condition']) where name = 'Grappled');

-- SRD is read-only
update public.compendium_entries set name = 'Hacked' where slug = 'aboleth';
insert into results select 'srd rows not editable',
  (select name from public.compendium_entries where kind = 'creature' and slug = 'aboleth' and owner_id is null) = 'Aboleth';

-- Private source + homebrew copy
insert into public.content_sources (id, key, title, kind, owner_id)
values ('40000000-0000-0000-0000-000000000001', 'test-private-book', 'My book', 'private', '00000000-0000-0000-0000-00000000c001');
insert into public.compendium_entries (source_id, kind, slug, name, summary, data, copied_from)
select '40000000-0000-0000-0000-000000000001', 'creature', 'swamp-hag', 'Swamp Hag', 'Medium fey · CR 5', data, id
from public.compendium_entries where kind = 'creature' and slug = 'green-hag';
insert into results select 'owner sees own private entry',
  exists (select 1 from public.search_compendium('swamp hag') where name = 'Swamp Hag');

-- save_creature: derives slug and summary; refuses sources the user doesn't own
insert into results select 'save_creature into own book',
  public.save_creature('40000000-0000-0000-0000-000000000001',
    '{"name":"Marsh Wyrd","size":"Large","type":"fey","alignment":"neutral evil","challenge_rating":0.5,"xp":100}') is not null;
insert into results select 'save_creature summary',
  (select summary from public.compendium_entries where slug = 'marsh-wyrd' and source_id = '40000000-0000-0000-0000-000000000001') = 'Large fey, neutral evil · CR 1/2 (100 XP)';
do $$ begin
  perform public.save_creature((select id from public.content_sources where key = 'srd-5.2.1'), '{"name":"Hack"}');
  insert into results values ('save_creature refuses srd', false);
exception when others then
  insert into results values ('save_creature refuses srd', true);
end $$;

-- Cannot create an open (SRD) source
do $$ begin
  insert into public.content_sources (key, title, kind) values ('test-fake-srd', 'Fake', 'srd');
  insert into results values ('user cannot create srd source', false);
exception when others then
  insert into results values ('user cannot create srd source', true);
end $$;

-- As DM 2 ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c002","role":"authenticated"}', true);
insert into results select 'other user cannot see private entry',
  not exists (select 1 from public.compendium_entries where slug = 'swamp-hag')
  and not exists (select 1 from public.search_compendium('swamp hag') where name = 'Swamp Hag');
insert into results select 'other user cannot see private source',
  not exists (select 1 from public.content_sources where key = 'test-private-book');
insert into results select 'other user still sees srd', exists (select 1 from public.compendium_entries where slug = 'aboleth');

-- Anonymous -------------------------------------------------------------------
reset role;
set local role anon;
do $$ begin
  perform count(*) from public.compendium_entries;
  insert into results values ('anon cannot read compendium', false);
exception when insufficient_privilege then
  insert into results values ('anon cannot read compendium', true);
end $$;

reset role;
select * from results order by pass, check_name;
rollback;

-- Visibility security test (T-00.06.04). Runs in a transaction and rolls back.
-- Proves a player cannot read DM-only entities or any entity_secrets row,
-- cannot see other worlds, and cannot write DM content.
-- Returns one row per check; every "pass" must be true.
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

-- Fixture users (rolled back at the end).
insert into auth.users (id, email, aud, role)
values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'player@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b001', 'outsider@test.local', 'authenticated', 'authenticated');

insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'Test World'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000d001', 'Other World');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Test Campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player');
insert into public.entities (id, world_id, type, name, visibility, visible_to, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'npc', 'Secret villain', 'dm', '{}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'place', 'Tavern', 'party', '{}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'item', 'Letter for player', 'players', '{00000000-0000-0000-0000-00000000a001}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'item', 'Letter for someone else', 'players', '{00000000-0000-0000-0000-00000000b001}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000002', 'place', 'Other world town', 'party', '{}', '00000000-0000-0000-0000-00000000d001');
insert into public.entity_secrets (entity_id, world_id, body) values
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '{"note":"The barkeep is a spy"}');

-- As the player --------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);

insert into results select 'player sees party + own letter only',
  (select array_agg(name order by name) from public.entities) = array['Letter for player', 'Tavern'];
insert into results select 'player reads no secrets', (select count(*) from public.entity_secrets) = 0;
insert into results select 'player sees only their world',
  (select array_agg(name) from public.worlds) = array['Test World'];
insert into results select 'player cannot see other members',
  (select count(*) from public.campaign_members where user_id <> '00000000-0000-0000-0000-00000000a001') = 0;

with u as (update public.entities set name = 'hacked' where id = '30000000-0000-0000-0000-000000000002' returning 1)
insert into results select 'player cannot edit entities', (select count(*) from u) = 0;

do $$ begin
  begin
    insert into public.entity_secrets (entity_id, world_id, body)
    values ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '{}');
    insert into results values ('player cannot write secrets', false);
  exception when insufficient_privilege then
    insert into results values ('player cannot write secrets', true);
  end;
end $$;

-- As an outsider (signed in, no membership) ------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
insert into results select 'outsider sees no entities, even ones addressed to them',
  (select count(*) from public.entities) = 0;
insert into results select 'outsider sees no worlds', (select count(*) from public.worlds) = 0;

-- As the DM -------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into results select 'DM sees all entities', (select count(*) from public.entities) = 5;
insert into results select 'DM reads secrets', (select count(*) from public.entity_secrets) = 1;

-- As anon -----------------------------------------------------------------------
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.entities;
    insert into results values ('anon blocked', false);
  exception when insufficient_privilege then
    insert into results values ('anon blocked', true);
  end;
end $$;

reset role;
select * from results;
rollback;

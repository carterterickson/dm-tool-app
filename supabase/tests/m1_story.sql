-- M1 security test: links, sessions, session log and combats are DM-only,
-- campaign story rows (threads, secrets, clues) stay hidden from players,
-- and rows cannot point across worlds or campaigns.
-- Runs in a transaction and rolls back. Every "pass" must be true.
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'player@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b001', 'outsider@test.local', 'authenticated', 'authenticated');

insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'Test World'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000d001', 'Other World');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Campaign A'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Campaign B'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'Other world campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player');

insert into public.entities (id, world_id, campaign_id, type, name, visibility, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, 'npc', 'Mayor', 'party', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'secret', 'The mayor is a vampire', 'dm', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'thread', 'Who burned the mill?', 'dm', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002', null, 'place', 'Far town', 'dm', '00000000-0000-0000-0000-00000000d001');

insert into public.entity_links (source_id, target_id, world_id, dm_only, context) values
  ('30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', true, 'the mayor');

insert into public.sessions (id, campaign_id, number, title) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'Smoke over the mill');
insert into public.session_events (session_id, campaign_id, kind, text) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'note', 'Party trusts the mayor');
insert into public.combats (session_id, campaign_id, state) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '{"round":1}');

-- Integrity (as owner) ---------------------------------------------------------
do $$ begin
  begin
    insert into public.entity_links (source_id, target_id, world_id)
    values ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001');
    insert into results values ('links cannot cross worlds', false);
  exception when raise_exception then
    insert into results values ('links cannot cross worlds', true);
  end;
  begin
    insert into public.entities (world_id, campaign_id, type, name, created_by)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'thread', 'x', '00000000-0000-0000-0000-00000000d001');
    insert into results values ('entity campaign must be in its world', false);
  exception when raise_exception then
    insert into results values ('entity campaign must be in its world', true);
  end;
  begin
    insert into public.session_events (session_id, campaign_id, kind)
    values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'note');
    insert into results values ('session events cannot claim another campaign', false);
  exception when raise_exception then
    insert into results values ('session events cannot claim another campaign', true);
  end;
end $$;

-- As the player --------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);

insert into results select 'player sees only the party NPC, no threads or secrets',
  (select array_agg(name) from public.entities) = array['Mayor'];
insert into results select 'player sees no links', (select count(*) from public.entity_links) = 0;
insert into results select 'player sees no sessions', (select count(*) from public.sessions) = 0;
insert into results select 'player sees no session log', (select count(*) from public.session_events) = 0;
insert into results select 'player sees no combats', (select count(*) from public.combats) = 0;

do $$ begin
  begin
    insert into public.sessions (campaign_id, number) values ('20000000-0000-0000-0000-000000000001', 2);
    insert into results values ('player cannot create sessions', false);
  exception when insufficient_privilege then
    insert into results values ('player cannot create sessions', true);
  end;
  begin
    perform public.set_entity_links('30000000-0000-0000-0000-000000000001', '[{"target":"30000000-0000-0000-0000-000000000002"}]');
    insert into results values ('player cannot write links via RPC', false);
  exception when raise_exception or insufficient_privilege then
    insert into results values ('player cannot write links via RPC', true);
  end;
end $$;

-- As an outsider -------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
insert into results select 'outsider sees nothing',
  (select count(*) from public.sessions) + (select count(*) from public.combats)
  + (select count(*) from public.entity_links) + (select count(*) from public.entities) = 0;

-- As the DM -------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into results select 'DM sees sessions, log and combat',
  (select count(*) from public.sessions) = 1 and (select count(*) from public.session_events) = 1
  and (select count(*) from public.combats) = 1;

select public.set_entity_links('30000000-0000-0000-0000-000000000003', jsonb_build_array(
  jsonb_build_object('target', '30000000-0000-0000-0000-000000000001', 'context', 'the mayor', 'dm_only', false),
  jsonb_build_object('target', '30000000-0000-0000-0000-000000000004'),
  jsonb_build_object('target', '30000000-0000-0000-0000-000000000003')));
insert into results select 'set_entity_links keeps same-world links, drops self and other-world',
  (select array_agg(target_id) from public.entity_links where source_id = '30000000-0000-0000-0000-000000000003')
  = array['30000000-0000-0000-0000-000000000001'::uuid];

with u as (update public.combats set state = '{"round":2}' returning 1)
insert into results select 'DM updates combat', (select count(*) from u) = 1;

-- As anon -----------------------------------------------------------------------
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.sessions;
    insert into results values ('anon blocked from sessions', false);
  exception when insufficient_privilege then
    insert into results values ('anon blocked from sessions', true);
  end;
end $$;

reset role;
select * from results;
rollback;

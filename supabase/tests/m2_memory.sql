-- M2 security test: appearances and memory-trainer cards are DM-only and cannot
-- point across worlds or campaigns. Runs in a transaction and rolls back.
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
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Campaign B');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player');
insert into public.entities (id, world_id, campaign_id, type, name, visibility, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, 'npc', 'Mayor', 'party', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002', null, 'location', 'Far town', 'dm', '00000000-0000-0000-0000-00000000d001');
insert into public.sessions (id, campaign_id, number, title, debrief) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'Smoke', '{"seeds":["x"]}');
insert into public.appearances (entity_id, session_id, campaign_id, role, note) values
  ('30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'met', 'Hired the party');
insert into public.review_cards (entity_id, card_key, world_id) values
  ('30000000-0000-0000-0000-000000000001', 'who', '10000000-0000-0000-0000-000000000001');

-- Integrity ------------------------------------------------------------------
do $$ begin
  begin
    insert into public.appearances (entity_id, session_id, campaign_id, role)
    values ('30000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'visited');
    insert into results values ('appearances cannot cross worlds', false);
  exception when raise_exception then
    insert into results values ('appearances cannot cross worlds', true);
  end;
  begin
    insert into public.appearances (entity_id, session_id, campaign_id, role)
    values ('30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'met');
    insert into results values ('appearances cannot claim another campaign', false);
  exception when raise_exception then
    insert into results values ('appearances cannot claim another campaign', true);
  end;
  begin
    insert into public.review_cards (entity_id, card_key, world_id)
    values ('30000000-0000-0000-0000-000000000001', 'want', '10000000-0000-0000-0000-000000000002');
    insert into results values ('review cards cannot claim another world', false);
  exception when raise_exception then
    insert into results values ('review cards cannot claim another world', true);
  end;
  begin
    insert into public.appearances (entity_id, session_id, campaign_id, role)
    values ('30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'danced');
    insert into results values ('appearance role is checked', false);
  exception when check_violation then
    insert into results values ('appearance role is checked', true);
  end;
end $$;

-- As the player ----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into results select 'player sees no appearances', (select count(*) from public.appearances) = 0;
insert into results select 'player sees no review cards', (select count(*) from public.review_cards) = 0;
do $$ begin
  begin
    insert into public.appearances (entity_id, session_id, campaign_id, role)
    values ('30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'mentioned');
    insert into results values ('player cannot write appearances', false);
  exception when insufficient_privilege then
    insert into results values ('player cannot write appearances', true);
  end;
end $$;

-- As an outsider -----------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
insert into results select 'outsider sees nothing',
  (select count(*) from public.appearances) + (select count(*) from public.review_cards) = 0;

-- As the DM ----------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into results select 'DM sees appearances and cards',
  (select count(*) from public.appearances) = 1 and (select count(*) from public.review_cards) = 1;
with u as (update public.review_cards set ease = 2.6, reps = 1, last_rating = 'knew' returning 1)
insert into results select 'DM updates a card', (select count(*) from u) = 1;
with u as (update public.sessions set debriefed_at = now() returning 1)
insert into results select 'DM saves a debrief', (select count(*) from u) = 1;

-- As anon ------------------------------------------------------------------------
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.appearances;
    insert into results values ('anon blocked from appearances', false);
  exception when insufficient_privilege then
    insert into results values ('anon blocked from appearances', true);
  end;
end $$;

reset role;
select * from results;
rollback;

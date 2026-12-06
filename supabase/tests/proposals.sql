-- Approval inbox and lore pitches security test. Runs in a transaction and rolls back.
-- Proves: players can only pitch (never approve), see only their own pitches and threads,
-- revise only until the DM decides; the DM sees and decides everything in the campaign.
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'ana@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a002', 'bo@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b001', 'outsider@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-00000000d001', 'Carter'), ('00000000-0000-0000-0000-00000000a001', 'Ana'),
  ('00000000-0000-0000-0000-00000000a002', 'Bo'), ('00000000-0000-0000-0000-00000000b001', 'Out')
  on conflict (id) do update set display_name = excluded.display_name;

insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'World'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000b001', 'Other world');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Camp A'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Camp B');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a002', 'player');
insert into public.entities (id, world_id, type, name, visibility, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'location', 'Tavern', 'party', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000002', 'location', 'Elsewhere', 'party', '00000000-0000-0000-0000-00000000b001');

set local role authenticated;

-- Ana pitches, trying to skip the DM -----------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into public.proposals (id, campaign_id, source, status, author_name, kind, entity_type, name, body, result_id) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'ai', 'approved', 'The DM', 'new', 'lore', 'Bell', 'A bell rings', '30000000-0000-0000-0000-000000000001');
insert into public.proposals (id, campaign_id, kind, target_id, body) values
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'addition', '30000000-0000-0000-0000-000000000001', 'Ale is watered');
insert into results select 'a player pitch stays a pending player pitch under their own name',
  (select source = 'player' and status = 'pending' and author_name = 'Ana' and result_id is null
     and author_id = '00000000-0000-0000-0000-00000000a001'
   from public.proposals where id = '50000000-0000-0000-0000-000000000001');
do $$ begin
  begin
    insert into public.proposals (campaign_id, name, body) values ('20000000-0000-0000-0000-000000000002', 'X', 'not my table');
    insert into results values ('cannot pitch to a campaign I am not in', false);
  exception when others then
    insert into results values ('cannot pitch to a campaign I am not in', true);
  end;
  begin
    insert into public.proposals (campaign_id, kind, target_id, body) values
      ('20000000-0000-0000-0000-000000000001', 'addition', '30000000-0000-0000-0000-000000000009', 'other world');
    insert into results values ('cannot target a page in another world', false);
  exception when others then
    insert into results values ('cannot target a page in another world', true);
  end;
  begin
    insert into public.entities (world_id, type, name) values ('10000000-0000-0000-0000-000000000001', 'lore', 'Sneaky canon');
    insert into results values ('player still cannot write lore directly', false);
  exception when others then
    insert into results values ('player still cannot write lore directly', true);
  end;
end $$;

-- Bo pitches too; neither sees the other's ------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}', true);
insert into public.proposals (id, campaign_id, name, body) values
  ('50000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Bo idea', 'Secret plan');
insert into results select 'Bo sees only his own pitch', (select array_agg(name) from public.proposals) = array['Bo idea'];
with u as (update public.proposals set body = 'hijacked' where id = '50000000-0000-0000-0000-000000000001' returning 1)
insert into results select 'Bo cannot edit Ana''s pitch', (select count(*) = 0 from u);

-- The DM decides --------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into results select 'DM sees every pitch in the campaign', (select count(*) = 3 from public.proposals);
update public.proposals set status = 'approved', decided_at = now() where id = '50000000-0000-0000-0000-000000000001';
update public.proposals set status = 'changes' where id = '50000000-0000-0000-0000-000000000002';
insert into public.proposal_comments (proposal_id, campaign_id, body) values
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Which ale?');
insert into results select 'DM can approve', (select status = 'approved' from public.proposals where id = '50000000-0000-0000-0000-000000000001');
insert into results select 'DM comment carries the DM name', (select author_name = 'Carter' from public.proposal_comments);

-- Ana sees the answer, revises, cannot self-approve ---------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into results select 'Ana reads the DM''s comment on her pitch', (select count(*) = 1 from public.proposal_comments);
update public.proposals set body = 'The ale is watered at the Tavern', status = 'approved' where id = '50000000-0000-0000-0000-000000000002';
insert into results select 'revising sends it back as pending, not approved',
  (select status = 'pending' and body like 'The ale%' from public.proposals where id = '50000000-0000-0000-0000-000000000002');
with u as (update public.proposals set body = 'changed after approval' where id = '50000000-0000-0000-0000-000000000001' returning 1)
insert into results select 'cannot edit a pitch after the DM decided', (select count(*) = 0 from u);
with d as (delete from public.proposals where id = '50000000-0000-0000-0000-000000000001' returning 1)
insert into results select 'cannot withdraw a decided pitch', (select count(*) = 0 from d);
insert into public.proposal_comments (proposal_id, campaign_id, body) values
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Darker ale');
insert into results select 'Ana replies on her own thread', (select count(*) = 2 from public.proposal_comments);
do $$ begin
  begin
    insert into public.proposal_comments (proposal_id, campaign_id, body) values
      ('50000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'butting in');
    insert into results values ('Ana cannot comment on Bo''s pitch', false);
  exception when others then
    insert into results values ('Ana cannot comment on Bo''s pitch', true);
  end;
end $$;

-- Bo and an outsider see none of Ana's thread ----------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}', true);
insert into results select 'Bo cannot read Ana''s thread', (select count(*) = 0 from public.proposal_comments);
with d as (delete from public.proposals where id = '50000000-0000-0000-0000-000000000003' returning 1)
insert into results select 'Bo can withdraw his pending pitch', (select count(*) = 1 from d);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
insert into results select 'outsider reads no pitches or comments',
  (select count(*) = 0 from public.proposals) and (select count(*) = 0 from public.proposal_comments);
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.proposals;
    insert into results values ('anon cannot read pitches', false);
  exception when insufficient_privilege then
    insert into results values ('anon cannot read pitches', true);
  end;
end $$;

reset role;
select * from results;
rollback;

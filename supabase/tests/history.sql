-- Activity history and undo security and behavior test. Runs in a transaction and rolls back.
-- Proves: saves are snapshotted once per burst, restores work and can be undone, deletes go to a
-- trash that brings back notes, links and reveal state, history is DM-only and capped.
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'ana@test.local', 'authenticated', 'authenticated');
insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'World');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Camp');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player');
insert into public.entities (id, world_id, type, name, summary, visibility, body, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'npc', 'Villain', 'Original', 'party', '{"md":"first draft"}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'location', 'Tavern', '', 'party', '{}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'lore', 'Old note', '', 'dm', '{}', '00000000-0000-0000-0000-00000000d001');
insert into public.entity_secrets (entity_id, world_id, body) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '{"md":"secret v1"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);

-- Edits ---------------------------------------------------------------------------------------
update public.entities set name = 'Villain v2' where id = '30000000-0000-0000-0000-000000000001';
update public.entities set name = 'Villain v3', summary = 'Changed' where id = '30000000-0000-0000-0000-000000000001';
insert into results select 'one snapshot per editing burst, holding the state before it',
  (select count(*) = 1 and min(name) = 'Villain' and min(entity ->> 'summary') = 'Original' and min(secret ->> 'md') = 'secret v1'
   from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000001');
update public.entities set updated_at = now() where id = '30000000-0000-0000-0000-000000000002';
insert into results select 'a save that changes nothing is not a version',
  (select count(*) = 0 from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000002');

reset role;
update public.entity_revisions set created_at = now() - interval '1 hour';
set local role authenticated;
update public.entity_secrets set body = '{"md":"secret v2"}' where entity_id = '30000000-0000-0000-0000-000000000001';
insert into results select 'a later DM-notes edit starts a new version',
  (select count(*) = 2 from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000001')
  and (select secret ->> 'md' = 'secret v1' and name = 'Villain v3' from public.entity_revisions
       where entity_id = '30000000-0000-0000-0000-000000000001' order by id desc limit 1);

-- Restore ---------------------------------------------------------------------------------------
select public.restore_revision((select min(id) from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000001'));
insert into results select 'restore brings back the name, text and DM notes',
  (select name = 'Villain' and summary = 'Original' from public.entities where id = '30000000-0000-0000-0000-000000000001')
  and (select body ->> 'md' = 'secret v1' from public.entity_secrets where entity_id = '30000000-0000-0000-0000-000000000001');
insert into results select 'a restore can itself be undone',
  (select count(*) = 3 from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000001')
  and (select name = 'Villain v3' and secret ->> 'md' = 'secret v2' from public.entity_revisions
       where entity_id = '30000000-0000-0000-0000-000000000001' order by id desc limit 1);

-- Players -----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into results select 'players cannot read history', (select count(*) = 0 from public.entity_revisions);
do $$ begin
  begin
    perform public.restore_revision((select min(id) from public.entity_revisions));
    insert into results values ('players cannot restore', false);
  exception when others then
    insert into results values ('players cannot restore', true);
  end;
  begin
    insert into public.entity_revisions (world_id, entity_id, name, type, action, entity)
    values ('10000000-0000-0000-0000-000000000001', gen_random_uuid(), 'x', 'npc', 'edit', '{}');
    insert into results values ('nobody writes history directly', false);
  exception when others then
    insert into results values ('nobody writes history directly', true);
  end;
end $$;

-- Trash ---------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into public.entity_links (source_id, target_id, world_id, dm_only, context) values
  ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', true, 'drinks here');
select public.set_reveal('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'partial');
delete from public.entities where id = '30000000-0000-0000-0000-000000000001';
insert into results select 'delete goes to the trash with links and reveal state',
  (select count(*) = 1 and min(jsonb_array_length(links)) = 1 and min(jsonb_array_length(campaign_state)) = 1
   from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000001' and action = 'delete')
  and not exists (select 1 from public.entities where id = '30000000-0000-0000-0000-000000000001');
select public.restore_revision((select id from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000001' and action = 'delete'));
insert into results select 'restore from trash brings back the entry, notes, link and reveal tier',
  (select name = 'Villain' from public.entities where id = '30000000-0000-0000-0000-000000000001')
  and (select body ->> 'md' = 'secret v1' from public.entity_secrets where entity_id = '30000000-0000-0000-0000-000000000001')
  and exists (select 1 from public.entity_links where source_id = '30000000-0000-0000-0000-000000000001' and context = 'drinks here')
  and (select tier = 'partial' from public.entity_campaign_state where entity_id = '30000000-0000-0000-0000-000000000001');
insert into results select 'a restored entry leaves the trash',
  (select count(*) = 0 from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000001' and action = 'delete');

-- Limits --------------------------------------------------------------------------------------
select set_config('app.force_snapshot', 'on', true);
do $$ begin
  for i in 1..35 loop
    update public.entities set summary = 'v' || i where id = '30000000-0000-0000-0000-000000000002';
  end loop;
end $$;
select set_config('app.force_snapshot', 'off', true);
insert into results select 'at most 30 versions per entry',
  (select count(*) = 30 from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000002');

delete from public.entities where id = '30000000-0000-0000-0000-000000000003';
reset role;
update public.entity_revisions set created_at = now() - interval '31 days' where entity_id = '30000000-0000-0000-0000-000000000003';
set local role authenticated;
delete from public.entities where id = '30000000-0000-0000-0000-000000000002';
insert into results select 'trash older than 30 days is emptied',
  (select count(*) = 0 from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000003')
  and (select count(*) > 0 from public.entity_revisions where entity_id = '30000000-0000-0000-0000-000000000002' and action = 'delete');

-- Deleting a whole world, and then its owner's account, works (2026-12-03 fix).
reset role;
insert into public.entities (id, world_id, type, name, created_by)
  select gen_random_uuid(), w.id, 'npc', 'Leftover', w.owner_id from public.worlds w;
delete from public.worlds where id = (select id from public.worlds order by created_at limit 1);
insert into results select 'deleting a world with entries works', true;
delete from auth.users;
insert into results select 'deleting a user who made entries works',
  (select count(*) = 0 from auth.users);

select * from results;
rollback;

-- M4 security test: assets, maps, fog state and asset files are DM-only,
-- and nothing can point across worlds. Runs in a transaction and rolls back.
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
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'Other world campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player');
insert into public.entities (id, world_id, type, name, visibility, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'npc', 'Mayor', 'party', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002', 'place', 'Far town', 'dm', '00000000-0000-0000-0000-00000000d001');
insert into public.sessions (id, campaign_id, number) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 1);

insert into public.assets (id, world_id, kind, name, path, mime, bytes, tags) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'image', 'Mill map',
   '10000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001.webp', 'image/webp', 1000, '{map}'),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'image', 'Far map',
   '10000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000002.webp', 'image/webp', 500, '{}');
insert into public.maps (id, world_id, name, asset_id) values
  ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Mill', '50000000-0000-0000-0000-000000000001');
insert into public.map_states (map_id, world_id, session_id, state) values
  ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, '{"fog":{"ops":[]}}'),
  ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '{}');
insert into storage.objects (bucket_id, name) values
  ('assets', '10000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001.webp');
insert into public.handouts (world_id, title, style, body) values
  ('10000000-0000-0000-0000-000000000001', 'A letter', 'letter', 'Meet me at the mill.');

-- Integrity (as owner) ---------------------------------------------------------
do $$ begin
  begin
    insert into public.assets (world_id, kind, name, path, mime, bytes)
    values ('10000000-0000-0000-0000-000000000001', 'image', 'x', '10000000-0000-0000-0000-000000000002/x.webp', 'image/webp', 1);
    insert into results values ('asset path must sit in its world folder', false);
  exception when check_violation then
    insert into results values ('asset path must sit in its world folder', true);
  end;
  begin
    insert into public.maps (world_id, name, asset_id)
    values ('10000000-0000-0000-0000-000000000001', 'x', '50000000-0000-0000-0000-000000000002');
    insert into results values ('map cannot use another world''s asset', false);
  exception when raise_exception then
    insert into results values ('map cannot use another world''s asset', true);
  end;
  begin
    insert into public.map_states (map_id, world_id, session_id)
    values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003');
    insert into results values ('fog state cannot use another world''s session', false);
  exception when raise_exception then
    insert into results values ('fog state cannot use another world''s session', true);
  end;
  begin
    insert into public.map_states (map_id, world_id, session_id)
    values ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null);
    insert into results values ('one working copy per map', false);
  exception when unique_violation then
    insert into results values ('one working copy per map', true);
  end;
  begin
    insert into public.asset_links (asset_id, entity_id, world_id, role)
    values ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'portrait');
    insert into results values ('asset links cannot cross worlds', false);
  exception when raise_exception then
    insert into results values ('asset links cannot cross worlds', true);
  end;
  begin
    insert into public.handouts (world_id, title, clue_id)
    values ('10000000-0000-0000-0000-000000000001', 'x', '30000000-0000-0000-0000-000000000004');
    insert into results values ('handout clue cannot cross worlds', false);
  exception when raise_exception then
    insert into results values ('handout clue cannot cross worlds', true);
  end;
end $$;
insert into public.asset_links (asset_id, entity_id, world_id, role) values
  ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'portrait');

-- As the player ----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into results select 'player sees no assets, maps, fog or links',
  (select count(*) from public.assets) + (select count(*) from public.maps)
  + (select count(*) from public.map_states) + (select count(*) from public.asset_links) = 0;
insert into results select 'player sees no unrevealed handouts', (select count(*) from public.handouts) = 0;
insert into results select 'player cannot read asset files',
  (select count(*) from storage.objects where bucket_id = 'assets') = 0;
do $$ begin
  begin
    insert into storage.objects (bucket_id, name) values ('assets', '10000000-0000-0000-0000-000000000001/evil.webp');
    insert into results values ('player cannot upload into the world folder', false);
  exception when insufficient_privilege then
    insert into results values ('player cannot upload into the world folder', true);
  end;
end $$;
insert into results select 'player storage meter is zero', (select bytes from public.asset_usage()) = 0;

-- As an outsider ---------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
do $$ begin
  begin
    insert into storage.objects (bucket_id, name) values ('assets', 'not-a-uuid/evil.webp');
    insert into results values ('junk folder names are refused', false);
  exception when insufficient_privilege then
    insert into results values ('junk folder names are refused', true);
  end;
end $$;

-- As the DM --------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into results select 'DM sees assets, maps and fog',
  (select count(*) from public.assets) = 2 and (select count(*) from public.maps) = 1
  and (select count(*) from public.map_states) = 2;
insert into results select 'DM sees handouts', (select count(*) from public.handouts) = 1;
insert into results select 'DM reads own asset files',
  (select count(*) from storage.objects where bucket_id = 'assets') = 1;
insert into storage.objects (bucket_id, name) values
  ('assets', '10000000-0000-0000-0000-000000000001/new.webp');
insert into results select 'DM uploads into own world folder', true;
insert into results select 'DM storage meter sums all worlds',
  (select bytes from public.asset_usage()) = 1500 and (select files from public.asset_usage()) = 2;
with u as (update public.map_states set state = '{"fog":{"ops":[1]}}' where session_id is null returning 1)
insert into results select 'DM saves fog', (select count(*) from u) = 1;

-- As anon ----------------------------------------------------------------------
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.maps;
    insert into results values ('anon blocked from maps', false);
  exception when insufficient_privilege then
    insert into results values ('anon blocked from maps', true);
  end;
end $$;
insert into results select 'anon cannot read asset files',
  (select count(*) from storage.objects) = 0;

reset role;
select * from results;
rollback;

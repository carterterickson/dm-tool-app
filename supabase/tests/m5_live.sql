-- M5 part 2 security test: shared recaps, handouts, live table bucket and Realtime topics.
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'ana@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a002', 'bo@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b001', 'out@test.local', 'authenticated', 'authenticated');
insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'World');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Camp');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a002', 'player');
insert into public.sessions (campaign_id, number, status, recap, recap_shared_at) values
  ('20000000-0000-0000-0000-000000000001', 1, 'played', 'Shared recap', now()),
  ('20000000-0000-0000-0000-000000000001', 2, 'played', 'Draft recap', null);
insert into public.assets (id, world_id, kind, name, path, thumb_path, mime, bytes) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'image', 'Wanted poster',
   '10000000-0000-0000-0000-000000000001/poster.webp', '10000000-0000-0000-0000-000000000001/poster-t.webp', 'image/webp', 10),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'image', 'Secret letter',
   '10000000-0000-0000-0000-000000000001/letter.webp', null, 'image/webp', 10),
  ('50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'image', 'Villain portrait',
   '10000000-0000-0000-0000-000000000001/villain.webp', null, 'image/webp', 10);
insert into storage.objects (bucket_id, name) values
  ('assets', '10000000-0000-0000-0000-000000000001/poster.webp'),
  ('assets', '10000000-0000-0000-0000-000000000001/poster-t.webp'),
  ('assets', '10000000-0000-0000-0000-000000000001/letter.webp'),
  ('assets', '10000000-0000-0000-0000-000000000001/villain.webp');

-- DM reveals: poster to the party, letter to Ana only.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into public.handout_reveals (campaign_id, asset_id, user_id, caption) values
  ('20000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', null, 'Posted in the square'),
  ('20000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000a001', '');
insert into storage.objects (bucket_id, name) values ('table', '20000000-0000-0000-0000-000000000001/map.webp');
insert into results select 'DM writes live frames', true;
insert into public.table_live (campaign_id, scene) values ('20000000-0000-0000-0000-000000000001', '{"mode":"title","title":"Hi"}');
insert into results select 'DM may send to the table topic',
  private.play_topic_ok('play:20000000-0000-0000-0000-000000000001', true);

-- As Ana.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into results select 'only shared recaps reach players',
  (select array_agg(coalesce(nullif(recap, ''), '-') order by number) from public.player_sessions('20000000-0000-0000-0000-000000000001'))
  = array['Shared recap', '-'];
insert into results select 'Ana sees party + her own handouts',
  (select array_agg(name order by name) from public.player_handouts('20000000-0000-0000-0000-000000000001'))
  = array['Secret letter', 'Wanted poster'];
insert into results select 'Ana can open revealed files and thumbnails only',
  (select array_agg(name order by name) from storage.objects where bucket_id = 'assets')
  = array['10000000-0000-0000-0000-000000000001/letter.webp', '10000000-0000-0000-0000-000000000001/poster-t.webp', '10000000-0000-0000-0000-000000000001/poster.webp'];
insert into results select 'Ana cannot list reveals directly', (select count(*) = 0 from public.handout_reveals);
insert into results select 'Ana reads the live scene', (select scene ->> 'title' = 'Hi' from public.table_live);
with u as (update public.table_live set scene = '{}' returning 1)
insert into results select 'Ana cannot change the live scene', (select count(*) = 0 from u);
insert into results select 'Ana reads live frames', (select count(*) = 1 from storage.objects where bucket_id = 'table');
do $$ begin
  begin
    insert into storage.objects (bucket_id, name) values ('table', '20000000-0000-0000-0000-000000000001/fake.webp');
    insert into results values ('players cannot write live frames', false);
  exception when insufficient_privilege then
    insert into results values ('players cannot write live frames', true);
  end;
end $$;
insert into results select 'Ana hears the table and her own topic',
  private.play_topic_ok('play:20000000-0000-0000-0000-000000000001', false)
  and private.play_topic_ok('play:20000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-00000000a001', false);
insert into results select 'Ana cannot hear Bo''s private topic',
  not private.play_topic_ok('play:20000000-0000-0000-0000-000000000001:00000000-0000-0000-0000-00000000a002', false);
insert into results select 'players cannot send', not private.play_topic_ok('play:20000000-0000-0000-0000-000000000001', true);
insert into results select 'junk topics are refused',
  not private.play_topic_ok('play:not-a-uuid', false) and not private.play_topic_ok('other:20000000-0000-0000-0000-000000000001', false);

-- As Bo.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}', true);
insert into results select 'Bo does not see Ana''s letter',
  (select array_agg(name) from public.player_handouts('20000000-0000-0000-0000-000000000001')) = array['Wanted poster'];
insert into results select 'Bo cannot open Ana''s letter file',
  (select count(*) = 0 from storage.objects where name like '%letter%');

-- As an outsider.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
insert into results select 'outsider sees no handouts',
  (select count(*) = 0 from public.player_handouts('20000000-0000-0000-0000-000000000001'));
insert into results select 'outsider reads no live scene', (select count(*) = 0 from public.table_live);
insert into results select 'outsider reads no files', (select count(*) = 0 from storage.objects);
insert into results select 'outsider hears nothing', not private.play_topic_ok('play:20000000-0000-0000-0000-000000000001', false);

reset role;
select * from results;
rollback;

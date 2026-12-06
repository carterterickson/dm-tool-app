-- Player world maps security test (T-10.02.04).
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'ana@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b001', 'out@test.local', 'authenticated', 'authenticated');
insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'World'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000b001', 'Other');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Camp');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player');
insert into public.assets (id, world_id, kind, name, path, mime, bytes, width, height) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'image', 'Coast',
   '10000000-0000-0000-0000-000000000001/coast.webp', 'image/webp', 10, 2000, 1500),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'image', 'Underdark',
   '10000000-0000-0000-0000-000000000001/under.webp', 'image/webp', 10, 2000, 1500);
insert into storage.objects (bucket_id, name) values
  ('assets', '10000000-0000-0000-0000-000000000001/coast.webp'),
  ('assets', '10000000-0000-0000-0000-000000000001/under.webp');
insert into public.maps (id, world_id, kind, name, asset_id, features) values
  ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'world', 'The Coast',
   '50000000-0000-0000-0000-000000000001', '[
     {"id":"p1","kind":"pin","label":"Duskport","visibility":"party","layer":"places","at":{"x":1,"y":2},"icon":"●","color":"#fff","childMapId":"x"},
     {"id":"p2","kind":"pin","label":"Cult lair","visibility":"dm","layer":"places","at":{"x":3,"y":4},"icon":"☠","color":"#f00"},
     {"id":"p3","kind":"pin","label":"Hidden cove","visibility":"party","layer":"secrets","at":{"x":5,"y":6},"icon":"?","color":"#0f0"}
   ]'),
  ('60000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'world', 'Underdark',
   '50000000-0000-0000-0000-000000000002', '[]');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into public.map_reveals (campaign_id, map_id) values
  ('20000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001');
insert into results select 'DM shares a map', true;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into results select 'Ana sees only the shared map',
  (select array_agg(name) from public.player_maps('20000000-0000-0000-0000-000000000001')) = array['The Coast'];
insert into results select 'only party pins outside the secrets layer',
  (select jsonb_path_query_array(features, '$[*].label') from public.player_maps('20000000-0000-0000-0000-000000000001'))
  = '["Duskport"]'::jsonb;
insert into results select 'child-map links are dropped',
  (select not (features -> 0 ? 'childMapId') from public.player_maps('20000000-0000-0000-0000-000000000001'));
insert into results select 'Ana can open the shared map picture only',
  (select array_agg(name) from storage.objects where bucket_id = 'assets') = array['10000000-0000-0000-0000-000000000001/coast.webp'];
insert into results select 'Ana cannot read maps directly', (select count(*) = 0 from public.maps);
insert into results select 'Ana cannot list reveals', (select count(*) = 0 from public.map_reveals);
do $$ begin
  begin
    insert into public.map_reveals (campaign_id, map_id) values
      ('20000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002');
    insert into results values ('players cannot share maps', false);
  exception when insufficient_privilege then
    insert into results values ('players cannot share maps', true);
  end;
end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
insert into results select 'outsider sees no maps', (select count(*) = 0 from public.player_maps('20000000-0000-0000-0000-000000000001'));
insert into results select 'outsider opens no map pictures',
  (select count(*) = 0 from storage.objects where name like '10000000-0000-0000-0000-000000000001/%');

reset role;
select * from results;
rollback;

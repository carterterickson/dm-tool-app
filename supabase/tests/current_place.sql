-- Current place test: a campaign's current place must be in its own world, and only
-- the world's DM can set it. Runs in a transaction and rolls back.
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'player@test.local', 'authenticated', 'authenticated');
insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'Test World'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000d001', 'Other World');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Campaign A');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'player');
insert into public.entities (id, world_id, type, name, visibility, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'location', 'Millbrook', 'party', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'location', 'Far town', 'party', '00000000-0000-0000-0000-00000000d001');

do $$ begin
  begin
    update public.campaigns set current_place_id = '30000000-0000-0000-0000-000000000002' where id = '20000000-0000-0000-0000-000000000001';
    insert into results values ('place from another world is refused', false);
  exception when raise_exception then
    insert into results values ('place from another world is refused', true);
  end;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
with u as (update public.campaigns set current_place_id = '30000000-0000-0000-0000-000000000001' returning 1)
insert into results select 'player cannot move the party', (select count(*) from u) = 0;

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}';
with u as (update public.campaigns set current_place_id = '30000000-0000-0000-0000-000000000001' where id = '20000000-0000-0000-0000-000000000001' returning 1)
insert into results select 'DM sets the current place', (select count(*) from u) = 1;

reset role;
delete from public.entities where id = '30000000-0000-0000-0000-000000000001';
insert into results select 'deleting the place clears it',
  (select current_place_id from public.campaigns where id = '20000000-0000-0000-0000-000000000001') is null;

select * from results;
rollback;

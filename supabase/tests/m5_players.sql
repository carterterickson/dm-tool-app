-- M5 player portal security test. Runs in a transaction and rolls back.
-- Proves: invites join the right campaign, players see only what the wiki allows at the right
-- reveal tier, "view as player" is DM-only and identical, sheets/journals/nudges stay private.
begin;

create temp table results (check_name text, pass boolean) on commit drop;
grant all on results to authenticated, anon;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000d001', 'dm@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a001', 'ana@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000a002', 'bo@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000b001', 'outsider@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-00000000d001', 'dm'), ('00000000-0000-0000-0000-00000000a001', 'ana'),
  ('00000000-0000-0000-0000-00000000a002', 'bo'), ('00000000-0000-0000-0000-00000000b001', 'out')
  on conflict (id) do nothing;

insert into public.worlds (id, owner_id, name) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000d001', 'World');
insert into public.campaigns (id, world_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Camp A'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Camp B');
insert into public.entities (id, world_id, campaign_id, type, name, summary, visibility, body, fields, created_by) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, 'npc', 'Villain', 'Secretly evil', 'dm', '{"md":"evil plans"}', '{}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', null, 'location', 'Tavern', 'Cozy', 'party', '{"md":"warm"}', '{}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', null, 'npc', 'Stranger', 'Hooded figure', 'dm', '{"md":"is the king"}', '{"role":"spy"}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', null, 'npc', 'Barkeep', 'Pours ale', 'party', '{"md":"owes money"}', '{"role":"barkeep"}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'thread', 'Camp B quest', '', 'party', '{}', '{}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'pc', 'Ana PC', 'Elf wizard 3', 'party', '{}', '{"ac":"12"}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'pc', 'Bo PC', 'Dwarf cleric 3', 'party', '{}', '{}', '00000000-0000-0000-0000-00000000d001'),
  ('30000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000001', null, 'location', 'Old ruin', 'Forgotten', 'party', '{}', '{}', '00000000-0000-0000-0000-00000000d001');

-- As the DM: invite, reveal tiers ---------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into public.campaign_invites (id, campaign_id, token) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'good-token'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'old-token');
update public.campaign_invites set revoked_at = now() where token = 'old-token';
select public.set_reveal('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'name');
select public.set_reveal('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'partial');
select public.set_reveal('30000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000001', 'hidden');

-- As anon: preview only --------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
insert into results select 'anon previews a valid invite',
  (select valid and campaign_name = 'Camp A' from public.invite_preview('good-token'));
insert into results select 'revoked invite previews as invalid',
  (select not valid from public.invite_preview('old-token'));
do $$ begin
  begin
    perform 1 from public.campaign_invites;
    insert into results values ('anon cannot list invites', false);
  exception when insufficient_privilege then
    insert into results values ('anon cannot list invites', true);
  end;
end $$;

-- Players join ------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
insert into results select 'player cannot read invites', (select count(*) from public.campaign_invites) = 0;
do $$ begin
  begin
    perform public.join_campaign('old-token');
    insert into results values ('revoked invite cannot join', false);
  exception when others then
    insert into results values ('revoked invite cannot join', true);
  end;
end $$;
insert into results select 'join returns the campaign',
  (select campaign_id = '20000000-0000-0000-0000-000000000001' from public.join_campaign('good-token', 'Ana'));
insert into results select 'joining twice is harmless',
  (select count(*) = 1 from public.join_campaign('good-token'));
insert into results select 'join sets the display name',
  (select display_name = 'Ana' from public.profiles where id = '00000000-0000-0000-0000-00000000a001');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}', true);
select public.join_campaign('good-token', 'Bo');

-- DM links PCs, sends a nudge ---------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into results select 'invite counts uses', (select uses = 2 from public.campaign_invites where token = 'good-token');
insert into public.pc_players (entity_id, campaign_id, user_id) values
  ('30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001'),
  ('30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a002');
do $$ begin
  begin
    insert into public.pc_players (entity_id, campaign_id, user_id) values
      ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001');
    insert into results values ('only PCs can be linked', false);
  exception when others then
    insert into results values ('only PCs can be linked', true);
  end;
end $$;
insert into public.player_nudges (campaign_id, user_id, text) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'You recognize this symbol');
insert into public.player_dm_notes (campaign_id, user_id, note) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a002', 'Give Bo a clear choice');
create temp table dm_view as select * from public.player_wiki('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001');
grant all on dm_view to authenticated;
insert into results select 'roster shows names and PCs',
  (select array_agg(display_name || ':' || (pcs -> 0 ->> 'name') order by display_name)
   from public.campaign_roster('20000000-0000-0000-0000-000000000001')) = array['Ana:Ana PC', 'Bo:Bo PC'];

-- As Ana ---------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}', true);
create temp table ana_view as select * from public.player_wiki('20000000-0000-0000-0000-000000000001');
insert into results select 'wiki: party lore, revealed NPC, own campaign only',
  (select array_agg(name order by name) from ana_view) = array['Ana PC', 'Barkeep', 'Bo PC', 'Stranger', 'Tavern'];
insert into results select 'wiki: name-only tier hides summary and body',
  (select summary = '' and body = '{}'::jsonb and fields = '{}'::jsonb from ana_view where name = 'Stranger');
insert into results select 'wiki: partial tier shows summary, not body',
  (select summary = 'Pours ale' and body = '{}'::jsonb from ana_view where name = 'Barkeep');
insert into results select 'wiki: full tier shows body',
  (select body ->> 'md' = 'warm' from ana_view where name = 'Tavern');
insert into results select 'view as player matches exactly',
  (select count(*) = 0 from (
     (select * from ana_view except select * from dm_view)
     union all (select * from dm_view except select * from ana_view)) d);
do $$ begin
  begin
    perform public.player_wiki('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a002');
    insert into results values ('player cannot view as someone else', false);
  exception when others then
    insert into results values ('player cannot view as someone else', true);
  end;
end $$;
insert into results select 'direct read skips narrowed and hidden rows',
  (select array_agg(name order by name) from public.entities) = array['Ana PC', 'Bo PC', 'Tavern'];

-- Sheets: own only, stats sync to the PC dossier.
insert into public.pc_sheets (entity_id, campaign_id, stats, want) values
  ('30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001', '{"ac":"15","hp_max":"22","class":"Wizard"}', 'Find my teacher');
do $$ begin
  begin
    insert into public.pc_sheets (entity_id, campaign_id) values
      ('30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000001');
    insert into results values ('player cannot write someone else''s sheet', false);
  exception when insufficient_privilege then
    insert into results values ('player cannot write someone else''s sheet', true);
  end;
end $$;

-- Journals with privacy.
insert into public.player_journals (campaign_id, title, privacy) values
  ('20000000-0000-0000-0000-000000000001', 'Private thoughts', 'private'),
  ('20000000-0000-0000-0000-000000000001', 'For the DM', 'dm'),
  ('20000000-0000-0000-0000-000000000001', 'For the party', 'party');
insert into public.party_notes (campaign_id, inventory) values ('20000000-0000-0000-0000-000000000001', '50 gp, rope');
insert into results select 'player sees own nudge', (select count(*) = 1 from public.player_nudges);
select public.mark_nudges_seen('20000000-0000-0000-0000-000000000001');
insert into results select 'mark seen works', (select seen_at is not null from public.player_nudges);
insert into results select 'player cannot read DM notes', (select count(*) = 0 from public.player_dm_notes);

-- As Bo -----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}', true);
insert into results select 'party sees only party journals',
  (select array_agg(title) from public.player_journals) = array['For the party'];
insert into results select 'Bo cannot read Ana''s sheet', (select count(*) = 0 from public.pc_sheets);
insert into results select 'Bo cannot read Ana''s nudge', (select count(*) = 0 from public.player_nudges);
insert into results select 'Bo reads party notes', (select inventory = '50 gp, rope' from public.party_notes);

-- As outsider ------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000b001","role":"authenticated"}', true);
do $$ begin
  begin
    perform public.player_wiki('20000000-0000-0000-0000-000000000001');
    insert into results values ('outsider cannot read the wiki', false);
  exception when others then
    insert into results values ('outsider cannot read the wiki', true);
  end;
end $$;
insert into results select 'outsider gets an empty roster',
  (select count(*) = 0 from public.campaign_roster('20000000-0000-0000-0000-000000000001'));
insert into results select 'outsider reads no party notes', (select count(*) = 0 from public.party_notes);

-- Back to the DM ---------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);
insert into results select 'DM reads dm and party journals, not private',
  (select array_agg(title order by title) from public.player_journals) = array['For the DM', 'For the party'];
insert into results select 'sheet stats synced to the PC dossier',
  (select fields ->> 'ac' = '15' and fields ->> 'hp_max' = '22' from public.entities where id = '30000000-0000-0000-0000-000000000006');

reset role;
select * from results;
rollback;

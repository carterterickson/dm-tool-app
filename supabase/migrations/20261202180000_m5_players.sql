-- M5 player portal (WS-10): invites, player <-> PC links, reveal tiers, character sheets,
-- journals, party notes, private nudges, DM notes per player.
-- Visibility stays on the server (ADR 0002): players read lore only through player_wiki(),
-- which applies visibility and reveal tiers; DM-only text never leaves entity_secrets.

-- Invites (T-10.01.01) -------------------------------------------------------
create table public.campaign_invites (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- 128 random bits, URL safe.
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  role public.member_role not null default 'player' check (role in ('player', 'viewer')),
  label text not null default '' check (length(label) <= 80),
  expires_at timestamptz not null default now() + interval '14 days',
  max_uses int check (max_uses is null or max_uses between 1 and 100),
  uses int not null default 0,
  revoked_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index campaign_invites_campaign_idx on public.campaign_invites (campaign_id);

-- Player <-> PC (T-10.01.03, T-10.01.04). One PC has one player; a player can have several PCs.
create table public.pc_players (
  entity_id uuid primary key references public.entities (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index pc_players_user_idx on public.pc_players (user_id);
create index pc_players_campaign_idx on public.pc_players (campaign_id);

create function private.pc_players_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.entities
    where id = new.entity_id and type = 'pc' and campaign_id = new.campaign_id
  ) then
    raise exception 'pc_players.entity_id must be a PC of the same campaign';
  end if;
  if not exists (
    select 1 from public.campaign_members where campaign_id = new.campaign_id and user_id = new.user_id
  ) then
    raise exception 'pc_players.user_id must be a member of the campaign';
  end if;
  return new;
end;
$$;
create trigger pc_players_check before insert or update on public.pc_players
  for each row execute function private.pc_players_check();

create function private.plays_pc(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pc_players where entity_id = e and user_id = (select auth.uid()));
$$;

-- Reveal tiers per campaign (T-10.02.02): hidden, name only, partial, full.
-- No row means the world-level visibility decides. A row reveals (or hides) the entity for that
-- campaign's players and narrows what they see.
alter table public.entity_campaign_state
  add column tier text not null default 'full' check (tier in ('hidden', 'name', 'partial', 'full')),
  add column revealed_at timestamptz;

-- True when one of my campaigns hides or narrows this entity. Security definer so hidden
-- state rows (which RLS keeps from players) still count.
create function private.is_narrowed_for_me(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.entity_campaign_state s
    join public.campaign_members m on m.campaign_id = s.campaign_id and m.user_id = (select auth.uid())
    where s.entity_id = e and s.tier <> 'full'
  );
$$;
revoke all on function private.is_narrowed_for_me from public;
grant execute on function private.is_narrowed_for_me to authenticated;

-- Players may read entity rows directly only when nothing narrows them, and only for their
-- own campaign's story entities. Everything else goes through player_wiki().
drop policy entities_player_select on public.entities;
create policy entities_player_select on public.entities for select to authenticated
  using (
    private.is_world_member(world_id)
    and (campaign_id is null or private.is_campaign_member(campaign_id))
    and (
      visibility in ('party', 'public')
      or (visibility = 'players' and (select auth.uid()) = any (visible_to))
    )
    and not private.is_narrowed_for_me(id)
  );

-- Character sheets the player edits (T-10.05.01, T-10.05.02, T-10.06.*) ----------
create table public.pc_sheets (
  entity_id uuid primary key references public.entities (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  portrait_url text not null default '' check (length(portrait_url) <= 500),
  ddb_url text not null default '' check (length(ddb_url) <= 500),
  backstory text not null default '' check (length(backstory) <= 20000),
  -- { class, level, species, ac, hp_max, speed, init, passive, saves, slots: {"1": 4, ...} }
  stats jsonb not null default '{}'::jsonb,
  want text not null default '' check (length(want) <= 500),
  fear text not null default '' check (length(fear) <= 500),
  voice text not null default '' check (length(voice) <= 500),
  features text not null default '' check (length(features) <= 8000),
  spells text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null
);

create function private.pc_sheets_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := coalesce(new.stats, '{}'::jsonb);
  synced jsonb := '{}'::jsonb;
  k text;
begin
  if not exists (
    select 1 from public.entities where id = new.entity_id and type = 'pc' and campaign_id = new.campaign_id
  ) then
    raise exception 'pc_sheets.entity_id must be a PC of the same campaign';
  end if;
  new.updated_at := now();
  -- Keep the DM's PC dossier numbers in step with the player's sheet (party strip, initiative).
  if coalesce((select sync_stats from public.player_settings where campaign_id = new.campaign_id), true) then
    foreach k in array array['ac', 'hp_max', 'init', 'passive'] loop
      if s ? k and (s ->> k) ~ '^-?[0-9]{1,3}$' then
        synced := synced || jsonb_build_object(k, s ->> k);
      end if;
    end loop;
    if synced <> '{}'::jsonb then
      update public.entities set fields = fields || synced where id = new.entity_id;
    end if;
  end if;
  return new;
end;
$$;

-- Campaign-level player settings.
create table public.player_settings (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  sync_stats boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger pc_sheets_sync before insert or update on public.pc_sheets
  for each row execute function private.pc_sheets_sync();

-- Journals with privacy (T-10.05.03) --------------------------------------------
create table public.player_journals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '' check (length(title) <= 200),
  body text not null default '' check (length(body) <= 50000),
  privacy text not null default 'private' check (privacy in ('private', 'dm', 'party')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index player_journals_campaign_idx on public.player_journals (campaign_id, created_at desc);

-- Party inventory and shared notes (T-10.05.04) ------------------------------------
create table public.party_notes (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  inventory text not null default '' check (length(inventory) <= 20000),
  notes text not null default '' check (length(notes) <= 20000),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null
);

-- Private nudges from the DM to one player's phone (T-10.06.04) ----------------------
create table public.player_nudges (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (length(text) between 1 and 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index player_nudges_user_idx on public.player_nudges (user_id, campaign_id, created_at desc);

-- The DM's notes on what helps each player engage (T-10.06.06). DM only.
create table public.player_dm_notes (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  note text not null default '' check (length(note) <= 4000),
  updated_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

-- RLS ------------------------------------------------------------------------------
alter table public.campaign_invites enable row level security;
alter table public.pc_players enable row level security;
alter table public.pc_sheets enable row level security;
alter table public.player_settings enable row level security;
alter table public.player_journals enable row level security;
alter table public.party_notes enable row level security;
alter table public.player_nudges enable row level security;
alter table public.player_dm_notes enable row level security;

create policy invites_dm on public.campaign_invites for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));

create policy pc_players_dm on public.pc_players for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy pc_players_member_select on public.pc_players for select to authenticated
  using (private.is_campaign_member(campaign_id));

create policy pc_sheets_dm on public.pc_sheets for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy pc_sheets_owner_select on public.pc_sheets for select to authenticated
  using (private.plays_pc(entity_id));
create policy pc_sheets_owner_insert on public.pc_sheets for insert to authenticated
  with check (private.plays_pc(entity_id));
create policy pc_sheets_owner_update on public.pc_sheets for update to authenticated
  using (private.plays_pc(entity_id)) with check (private.plays_pc(entity_id));

create policy player_settings_dm on public.player_settings for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));

create policy journals_author on public.player_journals for all to authenticated
  using (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id))
  with check (user_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
create policy journals_dm_read on public.player_journals for select to authenticated
  using (privacy in ('dm', 'party') and private.is_campaign_dm(campaign_id));
create policy journals_party_read on public.player_journals for select to authenticated
  using (privacy = 'party' and private.is_campaign_member(campaign_id));

create policy party_notes_rw on public.party_notes for all to authenticated
  using (private.is_campaign_member(campaign_id) or private.is_campaign_dm(campaign_id))
  with check (private.is_campaign_member(campaign_id) or private.is_campaign_dm(campaign_id));

create policy nudges_dm on public.player_nudges for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy nudges_own_select on public.player_nudges for select to authenticated
  using (user_id = (select auth.uid()));

create policy dm_notes_dm on public.player_dm_notes for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));

revoke all on public.campaign_invites, public.pc_players, public.pc_sheets, public.player_settings,
  public.player_journals, public.party_notes, public.player_nudges, public.player_dm_notes from anon;
grant select, insert, update, delete on public.campaign_invites, public.pc_players, public.pc_sheets,
  public.player_settings, public.player_journals, public.party_notes, public.player_nudges,
  public.player_dm_notes to authenticated;

-- Functions ------------------------------------------------------------------------

-- What an invite is for, before joining. Safe for signed-out visitors: names only.
create function public.invite_preview(p_token text)
returns table (campaign_name text, world_name text, valid boolean)
language sql stable security definer set search_path = '' as $$
  select c.name, w.name,
    (i.revoked_at is null and i.expires_at > now() and (i.max_uses is null or i.uses < i.max_uses))
  from public.campaign_invites i
  join public.campaigns c on c.id = i.campaign_id
  join public.worlds w on w.id = c.world_id
  where i.token = p_token;
$$;

-- Join a campaign with an invite (T-10.01.02). Idempotent for existing members.
create function public.join_campaign(p_token text, p_name text default null)
returns table (campaign_id uuid, world_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  inv public.campaign_invites;
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sign in first'; end if;
  select * into inv from public.campaign_invites where token = p_token for update;
  if inv.id is null or inv.revoked_at is not null or inv.expires_at <= now()
     or (inv.max_uses is not null and inv.uses >= inv.max_uses) then
    raise exception 'this invite has expired or was revoked';
  end if;
  if not exists (select 1 from public.campaign_members m where m.campaign_id = inv.campaign_id and m.user_id = uid)
     and not private.is_campaign_dm(inv.campaign_id) then
    insert into public.campaign_members (campaign_id, user_id, role) values (inv.campaign_id, uid, inv.role);
    update public.campaign_invites set uses = uses + 1 where id = inv.id;
  end if;
  if p_name is not null and length(trim(p_name)) between 1 and 60 then
    update public.profiles set display_name = trim(p_name) where id = uid;
  end if;
  return query select c.id, c.world_id from public.campaigns c where c.id = inv.campaign_id;
end;
$$;

-- Everyone at the table with names and PCs. Members and the DM only.
create function public.campaign_roster(p_campaign uuid)
returns table (user_id uuid, display_name text, role public.member_role, pcs jsonb, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, coalesce(p.display_name, ''), m.role,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name) order by e.name)
      from public.pc_players pp join public.entities e on e.id = pp.entity_id
      where pp.campaign_id = p_campaign and pp.user_id = m.user_id
    ), '[]'::jsonb),
    m.created_at
  from public.campaign_members m
  left join public.profiles p on p.id = m.user_id
  where m.campaign_id = p_campaign
    and (private.is_campaign_member(p_campaign) or private.is_campaign_dm(p_campaign))
  order by m.created_at;
$$;

-- The player wiki (T-10.02.01): every entity one player may see in one campaign, cut to its
-- reveal tier. The DM may pass p_as to "view as player"; both use this same filter.
create function public.player_wiki(p_campaign uuid, p_as uuid default null)
returns table (
  id uuid, type text, name text, summary text, aliases text[], tags text[], status text,
  body jsonb, fields jsonb, parent_id uuid, campaign_id uuid, tier text,
  updated_at timestamptz, revealed_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := coalesce(p_as, auth.uid());
  w uuid;
begin
  if viewer is distinct from auth.uid() then
    if not private.is_campaign_dm(p_campaign) then raise exception 'not allowed'; end if;
  elsif not (private.is_campaign_member(p_campaign) or private.is_campaign_dm(p_campaign)) then
    raise exception 'not allowed';
  end if;
  select c.world_id into w from public.campaigns c where c.id = p_campaign;
  return query
    with visible as (
      select e.*, s.tier as s_tier, s.revealed as s_revealed, s.revealed_at as s_revealed_at
      from public.entities e
      left join public.entity_campaign_state s on s.entity_id = e.id and s.campaign_id = p_campaign
      where e.world_id = w
        and e.archived_at is null
        and e.type <> 'inbox'
        and (e.campaign_id is null or e.campaign_id = p_campaign)
        and coalesce(s.tier, 'full') <> 'hidden'
        and (
          e.visibility in ('party', 'public')
          or (e.visibility = 'players' and viewer = any (e.visible_to))
          or coalesce(s.revealed, false)
        )
    )
    select v.id, v.type, v.name,
      case when coalesce(v.s_tier, 'full') = 'name' then '' else v.summary end,
      case when coalesce(v.s_tier, 'full') = 'name' then '{}'::text[] else v.aliases end,
      case when coalesce(v.s_tier, 'full') = 'full' then v.tags else '{}'::text[] end,
      case when coalesce(v.s_tier, 'full') = 'full' then v.status else '' end,
      case when coalesce(v.s_tier, 'full') = 'full' then v.body else '{}'::jsonb end,
      case when coalesce(v.s_tier, 'full') = 'full' then v.fields else '{}'::jsonb end,
      case when coalesce(v.s_tier, 'full') = 'full' then v.parent_id else null end,
      v.campaign_id, coalesce(v.s_tier, 'full'),
      v.updated_at, v.s_revealed_at
    from visible v
    order by v.name;
end;
$$;

-- Session facts players may know: numbers, titles, dates and shared recaps of played sessions.
create function public.player_sessions(p_campaign uuid)
returns table (number int, title text, play_date date, status text, recap text)
language sql stable security definer set search_path = '' as $$
  select s.number, s.title, s.play_date, s.status, ''::text
  from public.sessions s
  where s.campaign_id = p_campaign
    and (private.is_campaign_member(p_campaign) or private.is_campaign_dm(p_campaign))
  order by s.number desc
  limit 100;
$$;

-- A player marks their nudges seen without being able to rewrite them.
create function public.mark_nudges_seen(p_campaign uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.player_nudges set seen_at = now()
  where campaign_id = p_campaign and user_id = (select auth.uid()) and seen_at is null;
$$;

-- Set a reveal tier for one entity in one campaign (DM only).
create function public.set_reveal(p_entity uuid, p_campaign uuid, p_tier text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_campaign_dm(p_campaign) then raise exception 'not allowed'; end if;
  if not exists (
    select 1 from public.entities e join public.campaigns c on c.world_id = e.world_id
    where e.id = p_entity and c.id = p_campaign
  ) then raise exception 'entity is not in this campaign''s world'; end if;
  if p_tier not in ('hidden', 'name', 'partial', 'full') then raise exception 'bad tier'; end if;
  insert into public.entity_campaign_state (entity_id, campaign_id, revealed, tier, revealed_at)
  values (p_entity, p_campaign, p_tier <> 'hidden', p_tier,
          case when p_tier = 'hidden' then null else now() end)
  on conflict (entity_id, campaign_id) do update
    set revealed = excluded.revealed,
        tier = excluded.tier,
        revealed_at = case when excluded.revealed and not public.entity_campaign_state.revealed
                           then now() else public.entity_campaign_state.revealed_at end;
end;
$$;

revoke all on function public.invite_preview, public.join_campaign, public.campaign_roster,
  public.player_wiki, public.player_sessions, public.mark_nudges_seen, public.set_reveal from public;
grant execute on function public.invite_preview to anon, authenticated;
grant execute on function public.join_campaign, public.campaign_roster, public.player_wiki,
  public.player_sessions, public.mark_nudges_seen, public.set_reveal to authenticated;
revoke all on function private.plays_pc from public;
grant execute on function private.plays_pc to authenticated;

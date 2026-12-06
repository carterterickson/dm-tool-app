-- M2 memory loop: post-session debrief, entity appearances, recaps, memory trainer.
-- Consequences are an entity type ("consequence"), so they need no table of their own.
-- Everything here is DM-only. Players get recaps through the portal in M5.

-- Debrief state and recap sharing on each session ------------------------------
alter table public.sessions
  -- { decisions: {key: "approved"|"rejected"}, world_changes, spotlight: {pcId: true},
  --   seeds: [text], end_location_id, end_date }
  add column debrief jsonb not null default '{}'::jsonb,
  add column debriefed_at timestamptz,
  add column recap_shared_at timestamptz;

-- Who and what showed up in which session (F-06.02). One row per entity, session and role.
create table public.appearances (
  entity_id uuid not null references public.entities (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  role text not null check (role in ('met', 'mentioned', 'fought', 'revealed', 'visited', 'found', 'advanced')),
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (entity_id, session_id, role)
);
create index appearances_session_idx on public.appearances (session_id);
create index appearances_campaign_idx on public.appearances (campaign_id);

create function private.appearances_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.campaign_id <> (select campaign_id from public.sessions where id = new.session_id) then
    raise exception 'appearances.campaign_id must match its session';
  end if;
  if (select world_id from public.entities where id = new.entity_id)
     <> (select world_id from public.campaigns where id = new.campaign_id) then
    raise exception 'appearances must stay inside one world';
  end if;
  return new;
end;
$$;
create trigger appearances_check before insert or update on public.appearances
  for each row execute function private.appearances_check();

-- Memory trainer schedule (F-06.06). Cards are generated from entities; only the
-- spacing state is stored. card_key names the question, e.g. "who" or "want".
create table public.review_cards (
  entity_id uuid not null references public.entities (id) on delete cascade,
  card_key text not null check (card_key ~ '^[a-z_]{1,30}$'),
  world_id uuid not null references public.worlds (id) on delete cascade,
  ease real not null default 2.5 check (ease between 1.3 and 3.0),
  interval_days real not null default 0 check (interval_days >= 0),
  reps int not null default 0,
  lapses int not null default 0,
  due_at timestamptz not null default now(),
  last_rating text check (last_rating in ('knew', 'fuzzy', 'forgot')),
  updated_at timestamptz not null default now(),
  primary key (entity_id, card_key)
);
create index review_cards_due_idx on public.review_cards (world_id, due_at);

create function private.review_cards_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.world_id <> (select world_id from public.entities where id = new.entity_id) then
    raise exception 'review_cards.world_id must match its entity';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger review_cards_check before insert or update on public.review_cards
  for each row execute function private.review_cards_check();

-- RLS ------------------------------------------------------------------------
alter table public.appearances enable row level security;
alter table public.review_cards enable row level security;

create policy appearances_dm on public.appearances for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy review_cards_dm on public.review_cards for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));

revoke all on public.appearances, public.review_cards from anon;
grant select, insert, update, delete on public.appearances, public.review_cards to authenticated;

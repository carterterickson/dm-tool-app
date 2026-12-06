-- Approval inbox (F-06.05) and player lore pitches (F-10.04).
-- Players, transcripts and AI propose; the DM approves, edits or rejects. Nothing reaches the
-- lore until the DM approves it, because only the DM can write entities (ADR 0002).

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  source text not null default 'player' check (source in ('player', 'transcript', 'ai', 'dm')),
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  author_name text not null default '' check (length(author_name) <= 80),
  -- new: a new lore entry. addition: text to add to an existing entry.
  kind text not null default 'new' check (kind in ('new', 'addition')),
  target_id uuid references public.entities (id) on delete set null,
  entity_type text not null default 'lore' check (entity_type ~ '^[a-z][a-z_]{1,30}$'),
  name text not null default '' check (length(name) <= 200),
  body text not null default '' check (length(body) between 1 and 20000),
  -- Where it came from: a transcript moment, a message, a note.
  cite text not null default '' check (length(cite) <= 500),
  session_id uuid references public.sessions (id) on delete set null,
  confidence real check (confidence is null or confidence between 0 and 1),
  -- changes: the DM asked for changes. belief: approved as an in-world rumor, not canon.
  status text not null default 'pending' check (status in ('pending', 'changes', 'approved', 'belief', 'rejected')),
  result_id uuid references public.entities (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'new' and length(name) >= 1 or kind = 'addition')
);
create index proposals_campaign_idx on public.proposals (campaign_id, status, created_at desc);
create index proposals_author_idx on public.proposals (author_id, campaign_id);

create table public.proposal_comments (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  author_name text not null default '' check (length(author_name) <= 80),
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index proposal_comments_proposal_idx on public.proposal_comments (proposal_id, created_at);

-- Players can only pitch: whatever they send, the row stays a pending player pitch under
-- their own name. The DM's writes pass through unchanged.
create function private.proposals_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dm boolean := private.is_campaign_dm(new.campaign_id);
begin
  if tg_op = 'UPDATE' and new.campaign_id <> old.campaign_id then
    raise exception 'proposals.campaign_id cannot change';
  end if;
  if not dm then
    new.source := 'player';
    new.author_id := (select auth.uid());
    new.status := 'pending';
    new.result_id := null;
    new.decided_at := null;
    new.confidence := null;
    new.session_id := null;
  end if;
  if tg_op = 'INSERT' or new.author_id is distinct from old.author_id then
    new.author_name := coalesce(
      (select nullif(p.display_name, '') from public.profiles p where p.id = new.author_id),
      nullif(new.author_name, ''),
      case new.source when 'transcript' then 'Transcript' when 'ai' then 'Assistant' else 'Someone' end
    );
  end if;
  if new.target_id is not null and not exists (
    select 1 from public.entities e join public.campaigns c on c.world_id = e.world_id
    where e.id = new.target_id and c.id = new.campaign_id
  ) then
    raise exception 'proposals.target_id must be in the campaign''s world';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger proposals_guard before insert or update on public.proposals
  for each row execute function private.proposals_guard();

create function private.proposal_comments_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := (select auth.uid());
  select p.campaign_id into new.campaign_id from public.proposals p where p.id = new.proposal_id;
  new.author_name := coalesce((select nullif(p.display_name, '') from public.profiles p where p.id = new.author_id), 'Someone');
  return new;
end;
$$;
create trigger proposal_comments_guard before insert on public.proposal_comments
  for each row execute function private.proposal_comments_guard();

-- True when I wrote this proposal and am still in its campaign.
create function private.my_proposal(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.proposals p
    where p.id = pid and p.author_id = (select auth.uid()) and private.is_campaign_member(p.campaign_id)
  );
$$;
revoke all on function private.my_proposal from public;
grant execute on function private.my_proposal to authenticated;

-- RLS ------------------------------------------------------------------------------
alter table public.proposals enable row level security;
alter table public.proposal_comments enable row level security;

create policy proposals_dm on public.proposals for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy proposals_author_select on public.proposals for select to authenticated
  using (author_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
create policy proposals_author_insert on public.proposals for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
-- A player may revise or withdraw a pitch until the DM decides.
create policy proposals_author_update on public.proposals for update to authenticated
  using (author_id = (select auth.uid()) and status in ('pending', 'changes') and private.is_campaign_member(campaign_id))
  with check (author_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
create policy proposals_author_delete on public.proposals for delete to authenticated
  using (author_id = (select auth.uid()) and status in ('pending', 'changes') and private.is_campaign_member(campaign_id));

create policy proposal_comments_dm on public.proposal_comments for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy proposal_comments_author_select on public.proposal_comments for select to authenticated
  using (private.my_proposal(proposal_id));
create policy proposal_comments_author_insert on public.proposal_comments for insert to authenticated
  with check (private.my_proposal(proposal_id));

revoke all on public.proposals, public.proposal_comments from anon;
grant select, insert, update, delete on public.proposals, public.proposal_comments to authenticated;

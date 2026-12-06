-- AI assistant (WS-11): usage meter, per-user switches, and smart reminders.
-- AI never writes lore. Its drafts go to public.proposals (source 'ai') for the DM to approve.

-- One row per AI call, for the monthly cost meter and the spending limit.
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  feature text not null check (feature ~ '^[a-z][a-z_]{1,30}$'),
  model text not null check (length(model) <= 80),
  input_tokens int not null default 0 check (input_tokens >= 0),
  output_tokens int not null default 0 check (output_tokens >= 0),
  cost_usd numeric(10, 6) not null default 0 check (cost_usd >= 0),
  created_at timestamptz not null default now()
);
create index ai_usage_user_idx on public.ai_usage (user_id, created_at desc);

-- Which AI features are off, and a personal monthly limit under the server's cap.
create table public.ai_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  off text[] not null default '{}',
  monthly_limit_usd numeric(8, 2) check (monthly_limit_usd is null or monthly_limit_usd > 0),
  updated_at timestamptz not null default now()
);

-- Reminders picked by AI for the next session, each with where it came from.
create table public.ai_reminders (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete cascade,
  text text not null check (length(text) between 1 and 600),
  why text not null default '' check (length(why) <= 600),
  -- [{ kind: 'entity' | 'session' | 'event', id, label }]
  sources jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in ('open', 'dismissed', 'snoozed', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_reminders_campaign_idx on public.ai_reminders (campaign_id, status, created_at desc);

alter table public.ai_usage enable row level security;
alter table public.ai_settings enable row level security;
alter table public.ai_reminders enable row level security;

create policy ai_usage_own_select on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));
create policy ai_usage_own_insert on public.ai_usage for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy ai_settings_own on public.ai_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy ai_reminders_dm on public.ai_reminders for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));

grant select, insert on public.ai_usage to authenticated;
grant select, insert, update, delete on public.ai_settings to authenticated;
grant select, insert, update, delete on public.ai_reminders to authenticated;

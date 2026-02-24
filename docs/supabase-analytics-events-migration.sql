-- Run this migration in your Supabase SQL editor to create analytics_events table.
-- Used by AnalyticsService for anonymous session and tile-click tracking.

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('session', 'tile_click')),
  session_event text check (session_event in ('app_open', 'app_resume')),
  signal_name text,
  anonymous_id text not null,
  session_id text not null,
  created_at timestamptz not null default now()
);

-- Optional: RLS allow anonymous inserts (anon key) and no read for anon
alter table public.analytics_events enable row level security;

create policy "Allow anon insert" on public.analytics_events
  for insert to anon with check (true);

-- No select for anon so clients cannot read others' events
create policy "No anon read" on public.analytics_events
  for select to anon using (false);

comment on table public.analytics_events is 'Anonymous analytics: session (app_open/app_resume) and tile_click for 8 health signals';

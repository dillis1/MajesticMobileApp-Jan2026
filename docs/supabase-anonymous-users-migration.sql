-- ============================================================================
-- Anonymous Users Migration
-- Run all steps in order in the Supabase SQL editor.
-- ============================================================================

-- TODO: once all legacy anon_ prefixed user_ids have aged out of analytics_events,
-- run: ALTER TABLE public.analytics_events ALTER COLUMN user_id TYPE uuid USING user_id::uuid;
-- This enables efficient index joins between analytics_events and anonymous_users.

-- ============================================================================
-- Step 1: Create anonymous_users table with RLS
-- timestamptz used (not timestamp) to preserve timezone from ISO strings.
-- RLS required — without policies, anon-key upserts return 403.
-- ============================================================================

create table if not exists public.anonymous_users (
  id uuid primary key,
  username text,
  iphone_model text,
  ios_version text,
  timezone_atinstall text,
  app_version text,
  session_count integer default 0,
  install_timestamp timestamptz,
  last_seen_at timestamptz,
  daily_habit_ratio numeric
);

alter table public.anonymous_users enable row level security;

create policy "Allow anon insert" on public.anonymous_users
  for insert to anon with check (true);

create policy "Allow anon update" on public.anonymous_users
  for update to anon using (true);

create policy "Allow anon select" on public.anonymous_users
  for select to anon using (true);

-- ============================================================================
-- Step 2: update_daily_habit_ratio RPC
-- SECURITY DEFINER: runs as owner so internal UPDATE bypasses RLS.
-- event = 'tile_click' (not 'tile_opened') — matches live analytics_events column.
-- p_user_id::text cast bridges uuid param to text user_id column.
-- NULL guards prevent silent failure when install_timestamp is missing.
-- ============================================================================

create or replace function update_daily_habit_ratio(p_user_id uuid)
returns void
language plpgsql
security definer
as $$
declare
  active_days integer;
  days_since_install integer;
  denominator integer;
begin
  -- Count distinct active days in last 30 days (tile engagement, not passive opens)
  select count(distinct date(created_at))
  into active_days
  from public.analytics_events
  where user_id = p_user_id::text
    and event = 'tile_click'
    and created_at >= now() - interval '30 days';

  -- NULL guard: if install_timestamp is null (partial row / first upsert failed),
  -- now() - null propagates null and silently skips the update. Default to 1.
  -- Uses epoch seconds (not extract(day)) to get reliable total day count across
  -- all interval sizes — extract(day) only returns the day component, not total days.
  select coalesce(
    greatest(1, floor(extract(epoch from (now() - install_timestamp)) / 86400)::integer),
    1
  )
  into days_since_install
  from public.anonymous_users
  where id = p_user_id;

  -- Second guard: if row doesn't exist yet, days_since_install is null from SELECT
  if days_since_install is null then
    days_since_install := 1;
  end if;

  denominator := least(days_since_install, 30);

  update public.anonymous_users
  set daily_habit_ratio =
    case when denominator = 0
         then 0
         else active_days::numeric / denominator
    end
  where id = p_user_id;
end;
$$;

-- Stabilise SECURITY DEFINER ownership: function runs as postgres regardless of
-- who created it or whether the project is cloned/restored.
alter function update_daily_habit_ratio(uuid) owner to postgres;

-- Lock search_path so SECURITY DEFINER function can't be tricked by a manipulated
-- search_path even though table references are already fully qualified.
alter function update_daily_habit_ratio(uuid) set search_path = public;

-- ============================================================================
-- Step 3a: Username immutability trigger
-- Enforces username as immutable server-side. The permissive RLS update policy
-- would otherwise allow a buggy client to overwrite it.
-- Uses IS DISTINCT FROM (not <>) to handle NULL comparisons correctly.
-- ============================================================================

create or replace function prevent_username_update()
returns trigger as $$
begin
  if NEW.username is distinct from OLD.username then
    NEW.username := OLD.username;
  end if;
  return NEW;
end;
$$ language plpgsql;

drop trigger if exists lock_username on public.anonymous_users;

create trigger lock_username
before update on public.anonymous_users
for each row
execute function prevent_username_update();

-- ============================================================================
-- Step 3b: Indexes
-- ============================================================================

-- Composite index matches the RPC query exactly: filter user_id + event, sort created_at
create index if not exists idx_analytics_events_user_event_created
  on public.analytics_events (user_id, event, created_at desc);

-- Secondary index for admin/retention queries sorted by last activity
create index if not exists idx_anonymous_users_last_seen
  on public.anonymous_users (last_seen_at desc);

-- ============================================================================
-- Step 4: Add username column to analytics_events
-- Makes every event row self-describing — no join needed to identify a user.
-- Existing rows get NULL for username (acceptable).
-- ============================================================================

alter table public.analytics_events
  add column if not exists username text;

-- ============================================================================
-- Step 5: Remote Debug Flags
-- debug_flags is a JSONB blob. Always update with || merge to avoid nuking other flags.
--   Enable:  set debug_flags = coalesce(debug_flags, '{}'::jsonb) || '{"sleep_duration_trace": true}'::jsonb where username = 'calm-otter-482';
--   Disable: set debug_flags = coalesce(debug_flags, '{}'::jsonb) - 'sleep_duration_trace' where username = 'calm-otter-482';
-- ============================================================================

alter table public.anonymous_users
  add column if not exists debug_flags jsonb default '{}'::jsonb;

-- Username index for fast admin lookup (used in operational debug-flag workflow)
create index if not exists idx_anonymous_users_username
  on public.anonymous_users (username);

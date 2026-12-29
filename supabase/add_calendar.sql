-- Calendar entries for the Control Hub (bookings, meetings, deadlines).
-- Run in the Supabase SQL editor AFTER migrate_to_multitenant.sql. Safe to
-- re-run. It only adds a new table; existing tables are untouched.
--
-- Dates and times are stored as plain wall-clock values, so an entry never
-- shifts when the phone or server changes timezone.

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('booking', 'meeting', 'deadline')),
  title text not null,
  event_date date not null,
  start_time time,
  location text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists events_user_date_idx on events (user_id, event_date);

alter table events enable row level security;

drop policy if exists "own rows" on events;
create policy "own rows" on events
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

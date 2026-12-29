-- Deals table for the Control Hub (LLC business deals and book deals).
-- Run in the Supabase SQL editor AFTER migrate_to_multitenant.sql. Safe to
-- re-run. It only adds a new table; existing tables are untouched.

create table if not exists deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  kind text not null check (kind in ('llc', 'book')),
  title text not null,
  counterparty text not null default '',
  signing_as text not null default '',
  stage text not null default 'lead'
    check (stage in ('lead', 'negotiating', 'contract', 'signed', 'paid', 'lost')),
  value_usd numeric(12, 2) check (value_usd >= 0),
  next_step text not null default '',
  due_date date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists deals_user_id_idx on deals (user_id);

alter table deals enable row level security;

-- Foreign key checks bypass RLS, so the policy also confirms that a linked
-- contact belongs to the same user.
drop policy if exists "own rows" on deals;
create policy "own rows" on deals
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      contact_id is null
      or exists (
        select 1 from contacts c where c.id = contact_id and c.user_id = auth.uid()
      )
    )
  );

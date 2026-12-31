-- Email Inbox: messages sent to your author address, and your replies.
-- Run in the Supabase SQL editor after add_deals.sql and add_calendar.sql.
-- Safe to re-run. It only adds new tables; existing tables are untouched.

create table if not exists inbox_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid references contacts(id) on delete set null,
  resend_id text not null unique,
  message_id text not null default '',
  from_name text not null default '',
  from_email text not null,
  reply_to text not null default '',
  subject text not null default '',
  body text not null default '',
  attachments jsonb not null default '[]',
  -- False when the sender's own domain says the message may be forged.
  sender_ok boolean not null default true,
  received_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists inbox_messages_user_idx
  on inbox_messages (user_id, received_at desc);

create table if not exists inbox_replies (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references inbox_messages(id) on delete cascade,
  body text not null,
  sent_at timestamptz not null default now()
);

create index if not exists inbox_replies_message_idx on inbox_replies (message_id);

alter table inbox_messages enable row level security;
alter table inbox_replies enable row level security;

-- There is no insert policy on purpose: only the server adds messages and
-- replies, so nobody can plant a fake one from a browser.
drop policy if exists "read own" on inbox_messages;
create policy "read own" on inbox_messages for select using (auth.uid() = user_id);
drop policy if exists "delete own" on inbox_messages;
create policy "delete own" on inbox_messages for delete using (auth.uid() = user_id);
drop policy if exists "read own" on inbox_replies;
create policy "read own" on inbox_replies for select using (auth.uid() = user_id);

-- Marking as read is the only change allowed from a browser.
drop policy if exists "mark own read" on inbox_messages;
create policy "mark own read" on inbox_messages
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke update on inbox_messages from anon, authenticated;
grant update (read_at) on inbox_messages to authenticated;

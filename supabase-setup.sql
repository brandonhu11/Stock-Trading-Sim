-- Run this once in the Supabase SQL Editor.
-- It creates the table that stores each player's progress.
-- Emails and logins are stored by Supabase itself (in auth.users),
-- so this table only needs the game data.

create table public.progress (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  rounds_played integer        not null default 0,
  cash          numeric(12, 2) not null default 10000,
  holdings      jsonb          not null default '{}'::jsonb,  -- shares owned, like {"AAPL": 2.5}
  updated_at    timestamptz    not null default now()
);

-- Row level security: without the policies below, nobody can read or write any row.
alter table public.progress enable row level security;

grant select, insert, update on public.progress to authenticated;

-- Each logged-in player can only see and change their own row.
create policy "Players can read their own progress"
  on public.progress for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Players can create their own progress"
  on public.progress for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Players can update their own progress"
  on public.progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ALREADY RAN THIS FILE BEFORE THE "holdings" COLUMN EXISTED?
-- Then don't run the whole file again. Run only this one line instead:
--
--   alter table public.progress add column if not exists holdings jsonb not null default '{}'::jsonb;

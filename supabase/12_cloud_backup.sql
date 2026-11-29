-- 12 · Cloud backup of everything on the phone + profile photos
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- Each install signs in anonymously (no login screen). That anonymous user id is the account:
-- every row below belongs to it, and only that device can read or write it (row-level security).

-- ---------- 1. Workouts, history, custom exercises, settings ----------
-- One row per account. The app keeps working offline and uploads a fresh copy a few seconds after
-- anything changes (and on every launch), so this always mirrors the phone.
create table if not exists public.user_data (
  owner            uuid primary key references auth.users (id) on delete cascade,
  routines         jsonb not null default '[]'::jsonb,   -- My Workouts (name, colour, icon, exercises, sets × reps)
  sessions         jsonb not null default '[]'::jsonb,   -- every finished workout with all its sets
  custom_exercises jsonb not null default '[]'::jsonb,   -- exercises the user added or switched to "to failure"
  settings         jsonb not null default '{}'::jsonb,   -- units, theme, accent, rest timer, streak goal …
  workouts_count   integer generated always as (jsonb_array_length(sessions)) stored,
  app_version      text,
  updated_at       timestamptz not null default now()
);

alter table public.user_data enable row level security;

drop policy if exists "user_data: own row" on public.user_data;
create policy "user_data: own row" on public.user_data
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

-- ---------- 2. Profile photo ----------
alter table public.profiles add column if not exists avatar_path text;

-- private bucket: photos are only readable by their owner (and you, in the dashboard)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- each account can only touch its own folder: avatars/<user id>/avatar.jpg
drop policy if exists "avatars: read own" on storage.objects;
create policy "avatars: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: upload own" on storage.objects;
create policy "avatars: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: replace own" on storage.objects;
create policy "avatars: replace own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: delete own" on storage.objects;
create policy "avatars: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

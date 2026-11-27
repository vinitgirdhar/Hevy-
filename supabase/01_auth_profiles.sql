-- 01 · Profiles (one row per user, created by onboarding)
-- Run first. Also: Dashboard → Authentication → Sign In / Providers → enable "Allow anonymous sign-ins"
-- (onboarding creates an anonymous account so nobody needs an email to start).

create extension if not exists pgcrypto;

-- shared trigger: keeps updated_at fresh on every table that has it
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 32),
  age          smallint check (age between 10 and 100),
  sex          text check (sex in ('male', 'female')),
  height_cm    numeric(5,1) check (height_cm between 100 and 250),
  weight_kg    numeric(5,1) check (weight_kg between 25 and 300),
  goal         text check (goal in ('muscle', 'strength', 'general')),
  experience   text check (experience in ('beginner', 'intermediate', 'advanced')),
  weekly_goal  smallint not null default 4 check (weekly_goal between 1 and 7),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles: own row" on public.profiles;
create policy "profiles: own row" on public.profiles
  for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

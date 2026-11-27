-- 06 · Keep-alive
-- Free Supabase projects pause after ~7 days without API traffic. A tiny daily call to ping()
-- (Vercel cron → api/keepalive.js, see vercel.json) keeps it awake. It only bumps one counter row.

create table if not exists public.keepalive (
  id        smallint primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now(),
  pings     bigint not null default 0
);
insert into public.keepalive (id) values (1) on conflict (id) do nothing;

-- RLS on with no policies: nobody can read/write the table directly, only via ping()
alter table public.keepalive enable row level security;

create or replace function public.ping()
returns timestamptz
language sql
security definer
set search_path = ''
as $$
  update public.keepalive set pinged_at = now(), pings = pings + 1 where id = 1
  returning pinged_at;
$$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

-- check it works:  select public.ping();

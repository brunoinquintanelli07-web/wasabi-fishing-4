create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  points integer not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Players read their own profile. Only the server (service_role) writes.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

create policy "Players read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

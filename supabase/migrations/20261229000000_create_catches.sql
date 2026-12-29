-- Fish species. Rows arrive together with the fishing mechanics.
create table public.species (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null unique,
  -- Path under /public, such as /peces/tararira.webp. Null shows a silhouette.
  illustration text check (illustration like '/%')
);

-- One row per fish caught. Rows are never edited.
create table public.catches (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.profiles (id) on delete cascade,
  species_id text not null references public.species (id),
  scene_id text not null,
  weight_grams integer not null check (weight_grams > 0),
  points integer not null check (points >= 0),
  caught_at timestamptz not null default now()
);

create index catches_player_id_idx on public.catches (player_id);
create index catches_species_id_idx on public.catches (species_id);
create index profiles_points_idx on public.profiles (points desc);

-- Adds the points in the same transaction that stores the catch, so the total
-- always matches the history.
create schema if not exists private;

create function private.add_catch_points()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set points = points + new.points
  where id = new.player_id;
  return null;
end;
$$;

create trigger add_catch_points
  after insert on public.catches
  for each row execute function private.add_catch_points();

-- An account without a profile is not a player and sees nothing. The function
-- skips Row Level Security, otherwise the policy on profiles would call itself.
create function private.is_player()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;

revoke all on function private.add_catch_points() from public;
revoke all on function private.is_player() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_player() to authenticated;

alter table public.species enable row level security;
alter table public.catches enable row level security;

-- Players read everything. Only the server (service_role) records catches.
revoke all on public.species, public.catches from anon, authenticated, service_role;
grant select on public.species, public.catches to authenticated;
grant select, insert, update, delete on public.species to service_role;
grant select, insert on public.catches to service_role;

drop policy "Players read their own profile" on public.profiles;
create policy "Players read every profile"
  on public.profiles for select to authenticated
  using ((select private.is_player()));
create policy "Players read species"
  on public.species for select to authenticated
  using ((select private.is_player()));
create policy "Players read every catch"
  on public.catches for select to authenticated
  using ((select private.is_player()));

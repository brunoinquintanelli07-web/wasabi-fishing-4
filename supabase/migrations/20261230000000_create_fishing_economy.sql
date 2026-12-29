-- Coins, equipment and the state of each cast. The rules (odds, prices, fights)
-- live in src/features/game; these functions apply their result atomically.

-- Points now come from selling fish, not from catching them. `value` is what a
-- fish is worth, in coins and in points. An unsold fish is in the inventory.
drop trigger add_catch_points on public.catches;
drop function private.add_catch_points();
alter table public.catches rename column points to value;
alter table public.catches add column sold_at timestamptz;
create index catches_unsold_idx on public.catches (player_id) where sold_at is null;
grant update (sold_at) on public.catches to service_role;

alter table public.profiles
  add column coins integer not null default 0 check (coins >= 0),
  add column rod_id text not null default 'mojarrera',
  add column bait_id text not null default 'pan';

create table public.player_rods (
  player_id uuid not null references public.profiles (id) on delete cascade,
  rod_id text not null,
  primary key (player_id, rod_id)
);

create table public.player_baits (
  player_id uuid not null references public.profiles (id) on delete cascade,
  bait_id text not null,
  quantity integer not null check (quantity >= 0),
  primary key (player_id, bait_id)
);

-- The current cast of each player. A new cast replaces the previous one.
create table public.casts (
  player_id uuid primary key references public.profiles (id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  scene_id text not null,
  rod_id text not null,
  species_id text not null references public.species (id),
  weight_grams integer not null check (weight_grams > 0),
  seed bigint not null,
  distance real not null,
  bite_at timestamptz not null,
  strike_until timestamptz not null,
  hooked_at timestamptz,
  status text not null default 'waiting'
    check (status in ('waiting', 'hooked', 'landed', 'lost')),
  catch_id bigint references public.catches (id)
);

insert into public.species (id, name, illustration) values
  ('mojarra', 'Mojarra', '/peces/mojarra.svg'),
  ('castaneta', 'Castañeta', '/peces/castaneta.svg'),
  ('vieja-de-agua', 'Vieja de agua', '/peces/vieja-de-agua.svg'),
  ('bagre-amarillo', 'Bagre amarillo', '/peces/bagre-amarillo.svg'),
  ('bagre-negro', 'Bagre negro', '/peces/bagre-negro.svg'),
  ('pejerrey', 'Pejerrey', '/peces/pejerrey.svg'),
  ('boga', 'Boga', '/peces/boga.svg'),
  ('tararira', 'Tararira', '/peces/tararira.svg'),
  ('dorado', 'Dorado', '/peces/dorado.svg'),
  ('surubi', 'Surubí pintado', '/peces/surubi.svg');

-- Every player starts with a rod and some worms, besides the endless bread.
create function private.give_starter_kit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.player_rods values (new.id, 'mojarrera');
  insert into public.player_baits values (new.id, 'lombriz', 10);
  return null;
end;
$$;
revoke all on function private.give_starter_kit() from public;

create trigger give_starter_kit
  after insert on public.profiles
  for each row execute function private.give_starter_kit();

insert into public.player_rods select id, 'mojarrera' from public.profiles;
insert into public.player_baits select id, 'lombriz', 10 from public.profiles;

alter table public.player_rods enable row level security;
alter table public.player_baits enable row level security;
alter table public.casts enable row level security;
revoke all on public.player_rods, public.player_baits, public.casts
  from anon, authenticated, service_role;
grant select on public.player_rods, public.player_baits to authenticated;
grant select, insert, update on public.player_rods, public.player_baits, public.casts
  to service_role;

create policy "Players read their own rods"
  on public.player_rods for select to authenticated
  using ((select auth.uid()) = player_id);
create policy "Players read their own baits"
  on public.player_baits for select to authenticated
  using ((select auth.uid()) = player_id);
-- `casts` has no policy: it holds the fish before the player knows it.

-- Uses one bait and stores what is going to bite.
create function public.start_cast(
  p_player uuid, p_scene text, p_rod text, p_bait text, p_free_bait text,
  p_species text, p_weight integer, p_seed bigint, p_distance real,
  p_delay_ms integer, p_window_ms integer
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_left integer;
  v_id uuid := gen_random_uuid();
  v_bite timestamptz := now() + p_delay_ms * interval '1 millisecond';
begin
  perform 1 from public.profiles
    where id = p_player and rod_id = p_rod and bait_id = p_bait for update;
  if not found then raise exception 'equipment_changed'; end if;

  if p_bait <> p_free_bait then
    update public.player_baits set quantity = quantity - 1
      where player_id = p_player and bait_id = p_bait and quantity > 0
      returning quantity into v_left;
    if not found then raise exception 'no_bait'; end if;
    if v_left = 0 then
      update public.profiles set bait_id = p_free_bait where id = p_player;
    end if;
  end if;

  insert into public.casts as c (
    player_id, id, scene_id, rod_id, species_id, weight_grams, seed, distance,
    bite_at, strike_until
  ) values (
    p_player, v_id, p_scene, p_rod, p_species, p_weight, p_seed, p_distance,
    v_bite, v_bite + p_window_ms * interval '1 millisecond'
  )
  on conflict (player_id) do update set
    id = excluded.id, scene_id = excluded.scene_id, rod_id = excluded.rod_id,
    species_id = excluded.species_id, weight_grams = excluded.weight_grams,
    seed = excluded.seed, distance = excluded.distance,
    bite_at = excluded.bite_at, strike_until = excluded.strike_until,
    hooked_at = null, status = 'waiting', catch_id = null;
  return v_id;
end;
$$;

-- Hooks the fish if the strike came in time. Repeating the call is harmless.
create function public.hook_cast(p_player uuid, p_cast uuid, p_tolerance_ms integer)
returns setof public.casts
language plpgsql
set search_path = ''
as $$
begin
  update public.casts set status = 'hooked', hooked_at = now()
    where player_id = p_player and id = p_cast and status = 'waiting'
      and now() >= bite_at
      and now() <= strike_until + p_tolerance_ms * interval '1 millisecond';
  return query select * from public.casts
    where player_id = p_player and id = p_cast and status = 'hooked';
end;
$$;

-- Ends a fight. A cast stores one fish at most, however often this is called.
create function public.finish_cast(
  p_player uuid, p_cast uuid, p_landed boolean, p_value integer
) returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_cast public.casts;
  v_catch bigint;
begin
  select * into v_cast from public.casts
    where player_id = p_player and id = p_cast for update;
  if v_cast.status = 'landed' then return v_cast.catch_id; end if;
  if v_cast.status is distinct from 'hooked' then return null; end if;

  if p_landed then
    insert into public.catches (player_id, species_id, scene_id, weight_grams, value)
      values (p_player, v_cast.species_id, v_cast.scene_id, v_cast.weight_grams, p_value)
      returning id into v_catch;
  end if;
  update public.casts
    set status = case when p_landed then 'landed' else 'lost' end, catch_id = v_catch
    where player_id = p_player;
  return v_catch;
end;
$$;

-- Sells the given fish, or all of them when p_ids is null. Each coin earned is
-- also a permanent point. Fish that were already sold are ignored.
create function public.sell_catches(p_player uuid, p_ids bigint[])
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_total integer;
begin
  perform 1 from public.profiles where id = p_player for update;
  with sold as (
    update public.catches set sold_at = now()
      where player_id = p_player and sold_at is null
        and (p_ids is null or id = any (p_ids))
      returning value
  )
  select coalesce(sum(value), 0) into v_total from sold;
  update public.profiles
    set coins = coins + v_total, points = points + v_total
    where id = p_player;
  return v_total;
end;
$$;

create function public.buy_bait(
  p_player uuid, p_bait text, p_quantity integer, p_cost integer
) returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.profiles set coins = coins - p_cost
    where id = p_player and coins >= p_cost;
  if not found then raise exception 'no_coins'; end if;
  insert into public.player_baits as b values (p_player, p_bait, p_quantity)
    on conflict (player_id, bait_id)
    do update set quantity = b.quantity + excluded.quantity;
end;
$$;

create function public.buy_rod(p_player uuid, p_rod text, p_cost integer)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.profiles set coins = coins - p_cost, rod_id = p_rod
    where id = p_player and coins >= p_cost;
  if not found then raise exception 'no_coins'; end if;
  insert into public.player_rods values (p_player, p_rod) on conflict do nothing;
  -- Undoes the payment: the whole call is one transaction.
  if not found then raise exception 'already_owned'; end if;
end;
$$;

create function public.equip_rod(p_player uuid, p_rod text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.profiles set rod_id = p_rod
    where id = p_player and exists (
      select 1 from public.player_rods where player_id = p_player and rod_id = p_rod
    );
  if not found then raise exception 'not_owned'; end if;
end;
$$;

create function public.equip_bait(p_player uuid, p_bait text, p_free_bait text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.profiles set bait_id = p_bait
    where id = p_player and (p_bait = p_free_bait or exists (
      select 1 from public.player_baits
        where player_id = p_player and bait_id = p_bait and quantity > 0
    ));
  if not found then raise exception 'not_owned'; end if;
end;
$$;

-- Only the server calls them.
do $$
declare
  f regprocedure;
begin
  for f in
    select oid::regprocedure from pg_proc
    where pronamespace = 'public'::regnamespace and proname in (
      'start_cast', 'hook_cast', 'finish_cast', 'sell_catches', 'buy_bait',
      'buy_rod', 'equip_rod', 'equip_bait'
    )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

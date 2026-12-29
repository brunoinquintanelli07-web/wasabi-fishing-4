-- Equipment made of parts and the bets of the casino. The parts, their prices,
-- the roulette and the slot machine live in src/features/game; these functions
-- apply their result.
-- Nothing is deleted, and new parameters have a default, so the previous version
-- of the site keeps working until the new one is live.

-- Rods, reels, lines, hooks and floats that a player bought. The parts that cost
-- nothing belong to everybody and have no row.
create table public.player_gear (
  player_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null,
  primary key (player_id, item_id)
);

alter table public.profiles
  add column reel_id text not null default 'reel-de-pasta',
  add column line_id text not null default 'nylon',
  add column hook_id text not null default 'alambre',
  add column float_id text not null default 'redonda';

-- Rods used to include their reel, their line and a hook of their size: their
-- owners keep them, so that nobody lands smaller fish than before.
insert into public.player_gear
  select player_id, rod_id from public.player_rods where rod_id <> 'mojarrera';
insert into public.player_gear
  select r.player_id, part
  from public.player_rods r
  join (values
    ('telescopica', array['frontal-2000', 'monofilamento', 'acero']),
    ('spinning', array['frontal-4000', 'fluorocarbono', 'circular']),
    ('baitcasting', array['perfil-bajo', 'multifilamento', 'reforzado']),
    ('surubicera', array['rotativo', 'trenzado', 'forjado'])
  ) as kit (rod_id, parts) using (rod_id)
  cross join unnest(kit.parts) as part;
update public.profiles p set reel_id = kit.reel_id, line_id = kit.line_id, hook_id = kit.hook_id
  from (values
    ('telescopica', 'frontal-2000', 'monofilamento', 'acero'),
    ('spinning', 'frontal-4000', 'fluorocarbono', 'circular'),
    ('baitcasting', 'perfil-bajo', 'multifilamento', 'reforzado'),
    ('surubicera', 'rotativo', 'trenzado', 'forjado')
  ) as kit (rod_id, reel_id, line_id, hook_id)
  where p.rod_id = kit.rod_id;

-- The equipment as it was when the line was cast: strength, speed and so on.
alter table public.casts add column tackle jsonb;

-- A fish that was bet and lost. It stays in the history and in the diary.
alter table public.catches add column lost_at timestamptz;
drop index public.catches_unsold_idx;
create index catches_unsold_idx on public.catches (player_id)
  where sold_at is null and lost_at is null;
grant update (lost_at, value) on public.catches to service_role;

-- Every bet, with its result. The browser chooses the id, so that repeating a
-- request returns the same bet instead of placing another one.
create table public.bets (
  id uuid primary key,
  player_id uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in ('roulette', 'slots')),
  -- What was chosen on the roulette.
  choice text,
  kind text not null check (kind in ('points', 'fish')),
  stake integer not null check (stake > 0),
  catch_id bigint references public.catches (id),
  -- Where it stopped (a section of the wheel, or the stops of the reels) and
  -- what it paid for the choice made.
  section integer not null check (section >= 0),
  multiplier numeric(5, 2) not null check (multiplier >= 0),
  payout integer not null check (payout >= 0),
  created_at timestamptz not null default now()
);
create index bets_player_idx on public.bets (player_id, created_at desc);

alter table public.player_gear enable row level security;
alter table public.bets enable row level security;
revoke all on public.player_gear, public.bets from anon, authenticated, service_role;
grant select on public.player_gear, public.bets to authenticated;
grant select, insert on public.player_gear, public.bets to service_role;
create policy "Players read their own gear"
  on public.player_gear for select to authenticated
  using ((select auth.uid()) = player_id);
create policy "Players read their own bets"
  on public.bets for select to authenticated
  using ((select auth.uid()) = player_id);

-- The previous version of the site still buys rods here.
create or replace function public.buy_rod(p_player uuid, p_rod text, p_cost integer)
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
  insert into public.player_gear values (p_player, p_rod) on conflict do nothing;
end;
$$;

create function public.buy_gear(p_player uuid, p_item text, p_cost integer)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_cost <= 0 then raise exception 'invalid_cost'; end if;
  update public.profiles set coins = coins - p_cost
    where id = p_player and coins >= p_cost;
  if not found then raise exception 'no_coins'; end if;
  insert into public.player_gear values (p_player, p_item) on conflict do nothing;
  -- Undoes the payment: the whole call is one transaction.
  if not found then raise exception 'already_owned'; end if;
end;
$$;

-- Puts a whole set of parts. `p_free` lists those that belong to everybody.
create function public.set_tackle(
  p_player uuid, p_rod text, p_reel text, p_line text, p_hook text, p_float text,
  p_free text[]
) returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(array[p_rod, p_reel, p_line, p_hook, p_float]) as part
      where part is null or (part <> all (p_free) and not exists (
        select 1 from public.player_gear where player_id = p_player and item_id = part
      ))
  ) then raise exception 'not_owned'; end if;
  update public.profiles
    set rod_id = p_rod, reel_id = p_reel, line_id = p_line, hook_id = p_hook, float_id = p_float
    where id = p_player;
end;
$$;

-- Like the previous one, and keeps the equipment of the cast for the fight.
drop function public.start_cast(
  uuid, text, text, text, text, text, integer, bigint, real, integer, integer, boolean
);
create function public.start_cast(
  p_player uuid, p_scene text, p_rod text, p_bait text, p_free_bait text,
  p_species text, p_weight integer, p_seed bigint, p_distance real,
  p_delay_ms integer, p_window_ms integer, p_is_lure boolean default false,
  p_tackle jsonb default null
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

  if p_is_lure then
    perform 1 from public.player_baits
      where player_id = p_player and bait_id = p_bait and quantity > 0;
    if not found then raise exception 'no_bait'; end if;
  elsif p_bait <> p_free_bait then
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
    bite_at, strike_until, lure, tackle
  ) values (
    p_player, v_id, p_scene, p_rod, p_species, p_weight, p_seed, p_distance,
    v_bite, v_bite + p_window_ms * interval '1 millisecond',
    case when p_is_lure then p_bait end, p_tackle
  )
  on conflict (player_id) do update set
    id = excluded.id, scene_id = excluded.scene_id, rod_id = excluded.rod_id,
    species_id = excluded.species_id, weight_grams = excluded.weight_grams,
    seed = excluded.seed, distance = excluded.distance,
    bite_at = excluded.bite_at, strike_until = excluded.strike_until,
    lure = excluded.lure, tackle = excluded.tackle,
    hooked_at = null, status = 'waiting', catch_id = null;
  return v_id;
end;
$$;

-- A lost fish cannot be sold.
create or replace function public.sell_catches(p_player uuid, p_ids bigint[])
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
      where player_id = p_player and sold_at is null and lost_at is null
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

-- Applies one bet whose result the server has already drawn. Points leave and
-- return to the ranking; a fish is lost or multiplies its value. A new kind of
-- stake needs a branch here and in the check of the table.
create function public.place_bet(
  p_player uuid, p_bet uuid, p_game text, p_choice text, p_kind text,
  p_stake integer, p_catch bigint, p_section integer, p_multiplier numeric,
  p_limit integer
) returns setof public.bets
language plpgsql
set search_path = ''
as $$
declare
  v_bet public.bets;
  v_stake integer := p_stake;
  v_payout integer;
begin
  -- One bet, sale or purchase of a player at a time.
  perform 1 from public.profiles where id = p_player for update;
  if not found then raise exception 'invalid_bet'; end if;
  select * into v_bet from public.bets where id = p_bet;
  if found then
    if v_bet.player_id <> p_player then raise exception 'invalid_bet'; end if;
    return next v_bet;
    return;
  end if;

  if p_kind = 'points' then
    if p_stake is null or p_stake <= 0 or p_catch is not null then
      raise exception 'invalid_bet';
    end if;
    v_payout := least(round(v_stake * p_multiplier), p_limit);
    update public.profiles set points = points - v_stake + v_payout
      where id = p_player and points >= v_stake;
    if not found then raise exception 'no_points'; end if;
  elsif p_kind = 'fish' then
    select value into v_stake from public.catches
      where id = p_catch and player_id = p_player
        and sold_at is null and lost_at is null
      for update;
    if not found then raise exception 'no_fish'; end if;
    v_payout := least(round(v_stake * p_multiplier), p_limit);
    update public.catches
      set lost_at = case when v_payout = 0 then now() end,
        value = case when v_payout = 0 then value else v_payout end
      where id = p_catch;
  else
    raise exception 'invalid_bet';
  end if;

  return query insert into public.bets
    (id, player_id, game, choice, kind, stake, catch_id, section, multiplier, payout)
    values (p_bet, p_player, p_game, p_choice, p_kind, v_stake, p_catch, p_section,
      p_multiplier, v_payout)
    returning *;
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
      'buy_rod', 'buy_gear', 'set_tackle', 'start_cast', 'sell_catches', 'place_bet'
    )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

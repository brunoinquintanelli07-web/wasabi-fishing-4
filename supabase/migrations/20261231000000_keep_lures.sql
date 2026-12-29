-- A lure is not eaten: it comes back unless the line breaks. It is taken when a
-- fish is hooked and returned at the end of the fight, so leaving in the middle
-- of a lost fight does not save it.

-- Bait to give back at the end of the fight. Null for the baits that are eaten.
alter table public.casts add column lure text;

-- New parameters have a default, so the previous version of the site keeps working.
drop function public.start_cast(
  uuid, text, text, text, text, text, integer, bigint, real, integer, integer
);
drop function public.finish_cast(uuid, uuid, boolean, integer);

-- Uses one bait, unless it is a lure, and stores what is going to bite.
create function public.start_cast(
  p_player uuid, p_scene text, p_rod text, p_bait text, p_free_bait text,
  p_species text, p_weight integer, p_seed bigint, p_distance real,
  p_delay_ms integer, p_window_ms integer, p_is_lure boolean default false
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
    bite_at, strike_until, lure
  ) values (
    p_player, v_id, p_scene, p_rod, p_species, p_weight, p_seed, p_distance,
    v_bite, v_bite + p_window_ms * interval '1 millisecond',
    case when p_is_lure then p_bait end
  )
  on conflict (player_id) do update set
    id = excluded.id, scene_id = excluded.scene_id, rod_id = excluded.rod_id,
    species_id = excluded.species_id, weight_grams = excluded.weight_grams,
    seed = excluded.seed, distance = excluded.distance,
    bite_at = excluded.bite_at, strike_until = excluded.strike_until,
    lure = excluded.lure, hooked_at = null, status = 'waiting', catch_id = null;
  return v_id;
end;
$$;

-- Hooks the fish if the strike came in time. Repeating the call is harmless.
create or replace function public.hook_cast(
  p_player uuid, p_cast uuid, p_tolerance_ms integer
) returns setof public.casts
language plpgsql
set search_path = ''
as $$
declare
  v_lure text;
begin
  update public.casts set status = 'hooked', hooked_at = now()
    where player_id = p_player and id = p_cast and status = 'waiting'
      and now() >= bite_at
      and now() <= strike_until + p_tolerance_ms * interval '1 millisecond'
    returning lure into v_lure;
  if v_lure is not null then
    update public.player_baits set quantity = quantity - 1
      where player_id = p_player and bait_id = v_lure and quantity > 0;
    if not found then raise exception 'no_bait'; end if;
  end if;
  return query select * from public.casts
    where player_id = p_player and id = p_cast and status = 'hooked';
end;
$$;

-- Ends a fight. A cast stores one fish at most, however often this is called.
create function public.finish_cast(
  p_player uuid, p_cast uuid, p_landed boolean, p_value integer,
  p_line_broke boolean default false, p_free_bait text default 'pan'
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

  if v_cast.lure is not null then
    if p_line_broke then
      -- Without lures left, the player goes back to the free bait.
      update public.profiles set bait_id = p_free_bait
        where id = p_player and bait_id = v_cast.lure and not exists (
          select 1 from public.player_baits
            where player_id = p_player and bait_id = v_cast.lure and quantity > 0
        );
    else
      update public.player_baits set quantity = quantity + 1
        where player_id = p_player and bait_id = v_cast.lure;
    end if;
  end if;
  return v_catch;
end;
$$;

-- Only the server calls them.
do $$
declare
  f regprocedure;
begin
  for f in
    select oid::regprocedure from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('start_cast', 'hook_cast', 'finish_cast')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

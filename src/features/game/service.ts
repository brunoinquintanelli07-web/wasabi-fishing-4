import "server-only";
import { randomInt } from "node:crypto";
import type { Player } from "@/features/players/session";
import { isFishable, isOnDock, spotAt } from "@/features/scenes/cafe-del-bosque/layout";
import type { AvailableSceneId } from "@/features/scenes/registry";
import { getAdminClient } from "@/lib/supabase/admin";
import { retrieveLength, rollAttack, rollBite, strikeWindow } from "./bite";
import { findCake } from "./cakes";
import { GAMES, isChoice, MAX_PRIZE, OUTCOMES, pays, POINTS_BET, STAKES, type Game } from "./casino";
import {
  findBait,
  findSpecies,
  fishValue,
  type SpeciesId,
} from "./catalog";
import { replayFight, seedWithEarlyShark, sharkTick, TICKS_PER_SECOND, type FightSetup } from "./fight";
import {
  assemble,
  equip,
  findGear,
  isOwned,
  listGear,
  SLOTS,
  STARTER,
  type FightGear,
  type Slot,
  type Tackle,
} from "./gear";
import type { BetResult, GameAction, GameActions, GameState, Point } from "./types";

/** A request that the rules reject. The message is shown to the player. */
export class GameError extends Error {}

const FREE_BAIT = "pan";
/** Covers slow networks: the browser already checked the exact moment. */
const STRIKE_TOLERANCE_MS = 2500;
const LONGEST_FIGHT_MS = 10 * 60_000;
/** A lure can rest in the water for as long as the player wants. */
const LONGEST_RETRIEVE_MS = 15 * 60_000;
/** A cast that nothing attacks: the largest delay that the database accepts. */
const NEVER_MS = 2 ** 31 - 1;

/** Where each scene lets players fish. */
const WATERS: Record<
  AvailableSceneId,
  { isOnDock: typeof isOnDock; isFishable: typeof isFishable; spotAt: typeof spotAt }
> = {
  "cafe-del-bosque": { isOnDock, isFishable, spotAt },
};

const REJECTIONS: Record<string, string> = {
  equipment_changed: "Cambió tu equipo en otra ventana. Probá de nuevo.",
  no_bait: "No te queda esa carnada.",
  no_coins: "No te alcanzan las monedas.",
  already_owned: "Eso ya es tuyo.",
  not_owned: "Todavía no tenés eso.",
  no_points: "No te alcanzan los puntos.",
  no_fish: "Ese pez ya no está en tu mochila.",
  invalid_bet: "Apuesta inválida.",
};

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getAdminClient().rpc(name, args);
  if (!error) return data as T;
  const reason = REJECTIONS[error.message];
  if (reason) throw new GameError(reason);
  throw new Error(`${name}: ${error.message}`);
}

/**
 * Takes one unit away. It only writes if nobody changed the count in between,
 * so that two requests cannot spend the same one.
 */
async function takeOne(playerId: string, itemId: string) {
  const items = () => getAdminClient().from("player_baits");
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await items().select("quantity").eq("player_id", playerId).eq("bait_id", itemId).maybeSingle();
    if (error) throw new Error(`Could not read the backpack: ${error.message}`);
    if (!data?.quantity) throw new GameError("No te queda ninguna.");
    const taken = await items().update({ quantity: data.quantity - 1 })
      .eq("player_id", playerId).eq("bait_id", itemId).eq("quantity", data.quantity).select("quantity");
    if (taken.error) throw new Error(`Could not take it: ${taken.error.message}`);
    if (taken.data.length) return;
  }
  throw new GameError("Probá de nuevo.");
}

export async function getGameState(playerId: string): Promise<GameState> {
  const db = getAdminClient();
  const [profile, gear, baits, fish] = await Promise.all([
    db.from("profiles").select("coins, points, rod_id, reel_id, line_id, hook_id, float_id, bait_id").eq("id", playerId).single(),
    db.from("player_gear").select("item_id").eq("player_id", playerId),
    db.from("player_baits").select("bait_id, quantity").eq("player_id", playerId),
    db
      .from("catches")
      .select("id, species_id, weight_grams, value")
      .eq("player_id", playerId)
      .is("sold_at", null)
      .is("lost_at", null)
      .order("id", { ascending: false }),
  ]);
  const error = profile.error ?? gear.error ?? baits.error ?? fish.error;
  if (error) throw new Error(`Could not load the game: ${error.message}`);

  const { coins, points, rod_id, reel_id, line_id, hook_id, float_id, bait_id } = profile.data!;
  return {
    coins,
    points,
    tackle: { rod: rod_id, reel: reel_id, line: line_id, hook: hook_id, float: float_id },
    gear: gear.data!.map((row) => row.item_id),
    baitId: bait_id,
    baits: Object.fromEntries(
      baits.data!.filter((row) => !findCake(row.bait_id)).map((row) => [row.bait_id, row.quantity]),
    ),
    cakes: Object.fromEntries(
      baits.data!.filter((row) => findCake(row.bait_id)).map((row) => [row.bait_id, row.quantity]),
    ),
    fish: fish.data!.map((row) => ({
      id: row.id,
      speciesId: row.species_id,
      grams: row.weight_grams,
      value: row.value,
    })),
  };
}

interface CastRow {
  /** Null in the casts of the first version of the game. */
  tackle: FightGear | null;
  species_id: SpeciesId;
  weight_grams: number;
  seed: number;
  distance: number;
  hooked_at: string;
  status: string;
}

function fightSetup(cast: CastRow): FightSetup {
  return {
    seed: cast.seed,
    distance: cast.distance,
    grams: cast.weight_grams,
    difficulty: findSpecies(cast.species_id)!.difficulty,
    gear: cast.tackle ?? assemble(STARTER, findBait(FREE_BAIT)!),
    shark: sharkTick(cast.seed),
  };
}

const isPoint = (value: unknown): value is Point =>
  Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

const isSlot = (value: unknown): value is Slot => SLOTS.includes(value as Slot);
const isGame = (value: unknown): value is Game => Object.hasOwn(GAMES, text(value));

function castIdFrom(value: unknown): string {
  if (UUID.test(text(value))) return text(value);
  throw new GameError("Ese pez ya no está.");
}

/** Everybody owns the parts that cost nothing. */
const FREE_PARTS = SLOTS.flatMap((slot) => listGear(slot))
  .filter(({ price }) => price === 0)
  .map(({ id }) => id);

const putOn = (player: Player, tackle: Tackle) =>
  call("set_tackle", {
    p_player: player.id,
    p_rod: tackle.rod,
    p_reel: tackle.reel,
    p_line: tackle.line,
    p_hook: tackle.hook,
    p_float: tackle.float,
    p_free: FREE_PARTS,
  });

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Input arrives from the browser, so every handler checks what it uses. */
type Handlers = {
  [A in GameAction]: (
    player: Player,
    input: Partial<Record<keyof GameActions[A]["input"], unknown>>,
  ) => Promise<GameActions[A]["output"]>;
};

export const handlers: Handlers = {
  async cast(player, { sceneId, from, to, earlyShark }) {
    const water = Object.hasOwn(WATERS, text(sceneId))
      ? WATERS[sceneId as AvailableSceneId]
      : null;
    if (!water || !isPoint(from) || !isPoint(to)) {
      throw new GameError("Lanzamiento inválido.");
    }
    if (!water.isOnDock(from[0], from[1], 0.2)) {
      throw new GameError("Solo se puede pescar desde el muelle.");
    }
    const { tackle, baitId } = await getGameState(player.id);
    const bait = findBait(baitId)!;
    const setup = assemble(tackle, bait);
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (distance > setup.reach + 1 || !water.isFishable(to[0], to[1])) {
      throw new GameError("La línea no cayó en el agua.");
    }

    const random = () => randomInt(2 ** 32) / 2 ** 32;
    const spot = water.spotAt(to[0], to[1]);
    const roll = () => {
      if (!bait.isLure) {
        const bite = rollBite(bait, setup, distance, random, spot);
        return { ...bite, distance, after: null, window: strikeWindow(bite.species, setup) };
      }
      const length = retrieveLength(from, to, water.isFishable);
      const attack = rollAttack(bait, setup, distance, length, random, spot);
      return {
        ...attack,
        distance: distance - (attack.after ?? 0),
        // Nobody reels faster than their reel. The margin covers slow clocks.
        delay: attack.after === null ? NEVER_MS : Math.round((attack.after / setup.speed) * 900),
        window: LONGEST_RETRIEVE_MS,
      };
    };
    const bite = roll();
    const { strength, speed, capacity, hold } = setup;
    const castId = await call<string>("start_cast", {
      p_player: player.id,
      p_scene: sceneId,
      p_rod: tackle.rod,
      p_bait: baitId,
      p_free_bait: FREE_BAIT,
      p_species: bite.species.id,
      p_weight: bite.grams,
      // Asking for the shark can only cost the player, so the browser may ask.
      p_seed: earlyShark === true ? seedWithEarlyShark(() => randomInt(2 ** 32)) : randomInt(2 ** 32),
      p_distance: bite.distance,
      p_delay_ms: bite.delay,
      p_window_ms: bite.window,
      p_is_lure: Boolean(bait.isLure),
      p_tackle: { strength, speed, capacity, hold } satisfies FightGear,
    });
    return {
      castId,
      delay: bite.delay,
      window: bite.window,
      attackAfter: bite.after,
      state: await getGameState(player.id),
    };
  },

  async hook(player, input) {
    const castId = castIdFrom(input.castId);
    const [cast] = await call<CastRow[]>("hook_cast", {
      p_player: player.id,
      p_cast: castId,
      p_tolerance_ms: STRIKE_TOLERANCE_MS,
    });
    return { fight: cast ? fightSetup(cast) : null };
  },

  async finish(player, { toggles, ...input }) {
    const castId = castIdFrom(input.castId);
    const { data: cast, error } = await getAdminClient()
      .from("casts")
      .select("tackle, species_id, weight_grams, seed, distance, hooked_at, status")
      .eq("player_id", player.id)
      .eq("id", castId)
      .maybeSingle<CastRow>();
    if (error) throw new Error(`Could not load the cast: ${error.message}`);
    if (!cast?.hooked_at || !Array.isArray(toggles)) {
      throw new GameError("Ese pez ya no está.");
    }

    const fight = replayFight(fightSetup(cast), toggles);
    if (!fight?.result) throw new GameError("La pelea no coincide.");
    // Nobody lands a fish faster than the fight lasts.
    const elapsed = Date.now() - Date.parse(cast.hooked_at);
    const shortest = (fight.tick / TICKS_PER_SECOND) * 900 - 1500;
    if (cast.status === "hooked" && (elapsed < shortest || elapsed > LONGEST_FIGHT_MS)) {
      throw new GameError("La pelea no coincide.");
    }

    const value = fishValue(findSpecies(cast.species_id)!, cast.weight_grams);
    const catchId = await call<number | null>("finish_cast", {
      p_player: player.id,
      p_cast: castId,
      p_landed: fight.result === "landed",
      p_value: value,
      // The shark bites through the line.
      p_line_broke: ["snapped", "spooled", "eaten"].includes(fight.result),
      p_free_bait: FREE_BAIT,
    });
    return {
      result: fight.result,
      fish: catchId
        ? {
            id: catchId,
            speciesId: cast.species_id,
            grams: cast.weight_grams,
            value,
          }
        : null,
      state: await getGameState(player.id),
    };
  },

  async sell(player, { ids }) {
    if (ids !== undefined && !(Array.isArray(ids) && ids.every(Number.isSafeInteger))) {
      throw new GameError("Venta inválida.");
    }
    const earned = await call<number>("sell_catches", {
      p_player: player.id,
      p_ids: ids ?? null,
    });
    return { earned, state: await getGameState(player.id) };
  },

  async "buy-bait"(player, { baitId }) {
    const bait = findBait(text(baitId));
    if (!bait || bait.unlimited) throw new GameError("Esa carnada no se vende.");
    await call("buy_bait", {
      p_player: player.id,
      p_bait: bait.id,
      p_quantity: bait.pack,
      p_cost: bait.price * bait.pack,
    });
    return { state: await getGameState(player.id) };
  },

  async "buy-gear"(player, { slot, id }) {
    const part = isSlot(slot) ? findGear(slot, text(id)) : undefined;
    if (!isSlot(slot) || !part || part.price === 0) throw new GameError("Eso no se vende.");
    await call("buy_gear", { p_player: player.id, p_item: part.id, p_cost: part.price });
    // It is put on at once if it fits the rest.
    const { tackle, gear } = await getGameState(player.id);
    const change = equip(tackle, slot, part.id, gear);
    const isEquipped = "tackle" in change;
    if (isEquipped) await putOn(player, change.tackle);
    return { isEquipped, state: await getGameState(player.id) };
  },

  async "equip-gear"(player, { slot, id }) {
    const part = isSlot(slot) ? findGear(slot, text(id)) : undefined;
    const { tackle, gear } = await getGameState(player.id);
    if (!isSlot(slot) || !part || !isOwned(part, gear)) throw new GameError(REJECTIONS.not_owned);
    const change = equip(tackle, slot, part.id, gear);
    if ("problem" in change) throw new GameError(change.problem);
    await putOn(player, change.tackle);
    return { state: await getGameState(player.id) };
  },

  async "equip-bait"(player, { baitId }) {
    // The database only checks that it is theirs, and a cake is not a bait.
    if (!findBait(text(baitId))) throw new GameError(REJECTIONS.not_owned);
    await call("equip_bait", {
      p_player: player.id,
      p_bait: text(baitId),
      p_free_bait: FREE_BAIT,
    });
    return { state: await getGameState(player.id) };
  },
  async "buy-cake"(player, { cakeId }) {
    const cake = findCake(text(cakeId));
    if (!cake) throw new GameError("Esa torta no se vende.");
    await call("buy_bait", { p_player: player.id, p_bait: cake.id, p_quantity: 1, p_cost: cake.price });
    return { state: await getGameState(player.id) };
  },

  async "give-cake"(player, { cakeId }) {
    const cake = findCake(text(cakeId));
    if (!cake) throw new GameError("Esa torta no existe.");
    await takeOne(player.id, cake.id);
    return { state: await getGameState(player.id) };
  },

  async bet(player, { betId, game, choice, kind, points, catchId }) {
    const isPoints = kind === "points";
    const isValid = isPoints
      ? Number.isInteger(points) && Number(points) >= POINTS_BET.min && Number(points) <= POINTS_BET.max
      : Object.hasOwn(STAKES, text(kind)) && Number.isSafeInteger(catchId);
    if (!isGame(game) || !isChoice(game, choice) || !isValid || !UUID.test(text(betId))) throw new GameError(REJECTIONS.invalid_bet);
    // The draw. If this bet had already been placed, the database returns the first one.
    const section = randomInt(OUTCOMES[game]);
    const [bet] = await call<BetResult[]>("place_bet", {
      p_player: player.id,
      p_bet: betId,
      p_game: game,
      p_choice: choice ?? null,
      p_kind: kind,
      p_stake: isPoints ? points : null,
      p_catch: isPoints ? null : catchId,
      p_section: section,
      p_multiplier: pays(game, choice as string | undefined, section),
      p_limit: MAX_PRIZE,
    });
    return {
      game: bet.game,
      choice: bet.choice,
      kind: bet.kind,
      stake: bet.stake,
      section: bet.section,
      multiplier: Number(bet.multiplier),
      payout: bet.payout,
      state: await getGameState(player.id),
    };
  },
};

import "server-only";
import { randomInt } from "node:crypto";
import type { Player } from "@/features/players/session";
import { isFishable, isOnDock, spotAt } from "@/features/scenes/cafe-del-bosque/layout";
import type { AvailableSceneId } from "@/features/scenes/registry";
import { getAdminClient } from "@/lib/supabase/admin";
import { retrieveLength, rollAttack, rollBite, strikeWindow } from "./bite";
import {
  findBait,
  findRod,
  findSpecies,
  fishValue,
  type SpeciesId,
} from "./catalog";
import { replayFight, TICKS_PER_SECOND, type FightSetup } from "./fight";
import type { GameAction, GameActions, GameState, Point } from "./types";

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
  already_owned: "Ya tenés esa caña.",
  not_owned: "Todavía no tenés eso.",
};

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getAdminClient().rpc(name, args);
  if (!error) return data as T;
  const reason = REJECTIONS[error.message];
  if (reason) throw new GameError(reason);
  throw new Error(`${name}: ${error.message}`);
}

export async function getGameState(playerId: string): Promise<GameState> {
  const db = getAdminClient();
  const [profile, rods, baits, fish] = await Promise.all([
    db.from("profiles").select("coins, points, rod_id, bait_id").eq("id", playerId).single(),
    db.from("player_rods").select("rod_id").eq("player_id", playerId),
    db.from("player_baits").select("bait_id, quantity").eq("player_id", playerId),
    db
      .from("catches")
      .select("id, species_id, weight_grams, value")
      .eq("player_id", playerId)
      .is("sold_at", null)
      .order("id", { ascending: false }),
  ]);
  const error = profile.error ?? rods.error ?? baits.error ?? fish.error;
  if (error) throw new Error(`Could not load the game: ${error.message}`);

  return {
    coins: profile.data!.coins,
    points: profile.data!.points,
    rodId: profile.data!.rod_id,
    baitId: profile.data!.bait_id,
    rods: rods.data!.map((row) => row.rod_id),
    baits: Object.fromEntries(
      baits.data!.map((row) => [row.bait_id, row.quantity]),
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
  rod_id: string;
  species_id: SpeciesId;
  weight_grams: number;
  seed: number;
  distance: number;
  hooked_at: string;
  status: string;
}

function fightSetup(cast: CastRow): FightSetup {
  const { strength, speed } = findRod(cast.rod_id)!;
  return {
    seed: cast.seed,
    distance: cast.distance,
    grams: cast.weight_grams,
    difficulty: findSpecies(cast.species_id)!.difficulty,
    rod: { strength, speed },
  };
}

const isPoint = (value: unknown): value is Point =>
  Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

const text = (value: unknown) => (typeof value === "string" ? value : "");

function castIdFrom(value: unknown): string {
  if (/^[0-9a-f-]{36}$/.test(text(value))) return text(value);
  throw new GameError("Ese pez ya no está.");
}

/** Input arrives from the browser, so every handler checks what it uses. */
type Handlers = {
  [A in GameAction]: (
    player: Player,
    input: Partial<Record<keyof GameActions[A]["input"], unknown>>,
  ) => Promise<GameActions[A]["output"]>;
};

export const handlers: Handlers = {
  async cast(player, { sceneId, from, to }) {
    const water = Object.hasOwn(WATERS, text(sceneId))
      ? WATERS[sceneId as AvailableSceneId]
      : null;
    if (!water || !isPoint(from) || !isPoint(to)) {
      throw new GameError("Lanzamiento inválido.");
    }
    if (!water.isOnDock(from[0], from[1], 0.2)) {
      throw new GameError("Solo se puede pescar desde el muelle.");
    }
    const { rodId, baitId } = await getGameState(player.id);
    const rod = findRod(rodId)!;
    const bait = findBait(baitId)!;
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (distance > rod.reach + 1 || !water.isFishable(to[0], to[1])) {
      throw new GameError("La línea no cayó en el agua.");
    }

    const random = () => randomInt(2 ** 32) / 2 ** 32;
    const spot = water.spotAt(to[0], to[1]);
    const roll = () => {
      if (!bait.isLure) {
        const bite = rollBite(bait, distance, random, spot);
        return { ...bite, distance, after: null, window: strikeWindow(bite.species) };
      }
      const attack = rollAttack(bait, distance, retrieveLength(from, to, water.isFishable), random, spot);
      return {
        ...attack,
        distance: distance - (attack.after ?? 0),
        // Nobody reels faster than the rod. The margin covers slow clocks.
        delay: attack.after === null ? NEVER_MS : Math.round((attack.after / rod.speed) * 900),
        window: LONGEST_RETRIEVE_MS,
      };
    };
    const bite = roll();
    const castId = await call<string>("start_cast", {
      p_player: player.id,
      p_scene: sceneId,
      p_rod: rodId,
      p_bait: baitId,
      p_free_bait: FREE_BAIT,
      p_species: bite.species.id,
      p_weight: bite.grams,
      p_seed: randomInt(2 ** 32),
      p_distance: bite.distance,
      p_delay_ms: bite.delay,
      p_window_ms: bite.window,
      p_is_lure: Boolean(bait.isLure),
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
      .select("rod_id, species_id, weight_grams, seed, distance, hooked_at, status")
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
      p_line_broke: fight.result === "snapped" || fight.result === "spooled",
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

  async "buy-rod"(player, { rodId }) {
    const rod = findRod(text(rodId));
    if (!rod) throw new GameError("Esa caña no se vende.");
    await call("buy_rod", { p_player: player.id, p_rod: rod.id, p_cost: rod.price });
    return { state: await getGameState(player.id) };
  },

  async "equip-rod"(player, { rodId }) {
    await call("equip_rod", { p_player: player.id, p_rod: text(rodId) });
    return { state: await getGameState(player.id) };
  },

  async "equip-bait"(player, { baitId }) {
    await call("equip_bait", {
      p_player: player.id,
      p_bait: text(baitId),
      p_free_bait: FREE_BAIT,
    });
    return { state: await getGameState(player.id) };
  },
};

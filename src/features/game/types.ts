import type { Game, StakeKind } from "./casino.ts";
import type { CakeId } from "./cakes.ts";
import type { BaitId, SpeciesId } from "./catalog.ts";
import type { FightResult, FightSetup } from "./fight.ts";
import type { Slot, Tackle } from "./gear.ts";

export interface StoredFish {
  id: number;
  speciesId: SpeciesId;
  grams: number;
  value: number;
}

/** Everything a player owns, as the server knows it. */
export interface GameState {
  coins: number;
  points: number;
  /** Parts in use. */
  tackle: Tackle;
  /** Parts bought. Those that cost nothing are not listed. */
  gear: string[];
  baitId: BaitId;
  baits: Partial<Record<BaitId, number>>;
  cakes: Partial<Record<CakeId, number>>;
  /** Caught and neither sold nor lost, newest first. */
  fish: StoredFish[];
}

export type Point = [x: number, z: number];

/** A corner of the water where some species bite more. */
export interface FishingSpot {
  id: string;
  name: string;
  description: string;
  x: number;
  z: number;
  radius: number;
  favours: SpeciesId[];
}

/** Requests and responses of POST /api/game/<action>. */
export interface GameActions {
  cast: {
    /** `earlyShark`: no shark has been seen yet in this game. */
    input: { sceneId: string; from: Point; to: Point; earlyShark: boolean };
    output: {
      castId: string;
      /** With a float: milliseconds until the bite, and to strike after it. */
      delay: number;
      window: number;
      /** With a lure: metres reeled before the attack. Null if there is none. */
      attackAfter: number | null;
      state: GameState;
    };
  };
  hook: {
    input: { castId: string };
    /** Null when the strike came too late. */
    output: { fight: FightSetup | null };
  };
  finish: {
    input: { castId: string; toggles: number[] };
    output: { result: FightResult; fish: StoredFish | null; state: GameState };
  };
  sell: {
    /** Without ids, sells everything. */
    input: { ids?: number[] };
    output: { earned: number; state: GameState };
  };
  "buy-bait": { input: { baitId: string }; output: { state: GameState } };
  "buy-gear": {
    input: { slot: Slot; id: string };
    /** False when it does not fit the rest of the equipment, so it goes to the backpack. */
    output: { isEquipped: boolean; state: GameState };
  };
  "equip-gear": { input: { slot: Slot; id: string }; output: { state: GameState } };
  bet: {
    /** `betId` makes it safe to repeat: the same id is always the same bet. */
    input: {
      betId: string;
      game: Game;
      /** Of the roulette: an id of ROULETTE_BETS. */
      choice?: string;
      kind: StakeKind;
      points?: number;
      catchId?: number;
    };
    output: BetResult & { state: GameState };
  };
  "equip-bait": { input: { baitId: string }; output: { state: GameState } };
  "buy-cake": { input: { cakeId: string }; output: { state: GameState } };
  /** Takes one cake out of the backpack. */
  "give-cake": { input: { cakeId: string }; output: { state: GameState } };
}

export interface BetResult {
  game: Game;
  choice: string | null;
  kind: StakeKind;
  stake: number;
  /** Where it stopped: a position in WHEEL, or the stops of the three reels. */
  section: number;
  multiplier: number;
  payout: number;
}

export type GameAction = keyof GameActions;

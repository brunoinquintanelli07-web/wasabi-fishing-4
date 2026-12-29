import type { BaitId, RodId, SpeciesId } from "./catalog.ts";
import type { FightResult, FightSetup } from "./fight.ts";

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
  rodId: RodId;
  baitId: BaitId;
  rods: RodId[];
  baits: Partial<Record<BaitId, number>>;
  /** Caught and not sold yet, newest first. */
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
    input: { sceneId: string; from: Point; to: Point };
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
  "buy-rod": { input: { rodId: string }; output: { state: GameState } };
  "equip-rod": { input: { rodId: string }; output: { state: GameState } };
  "equip-bait": { input: { baitId: string }; output: { state: GameState } };
}

export type GameAction = keyof GameActions;

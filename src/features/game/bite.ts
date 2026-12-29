import {
  RARITY_WEIGHT,
  SPECIES,
  type Bait,
  type BaitId,
  type Species,
} from "./catalog.ts";
import type { Setup } from "./gear.ts";
import type { FishingSpot, Point } from "./types.ts";

export interface Bite {
  species: Species;
  grams: number;
  /** Milliseconds from the cast to the bite. */
  delay: number;
}

/** How much more a species bites in its favourite corners. */
const FAVOURITE = 2.5;

/** Relative chance of each species for a bait, a distance from the dock and a fishing spot. */
export function biteChances(baitId: BaitId, distance: number, spot?: Pick<FishingSpot, "favours">) {
  return SPECIES.map((species) => {
    // Appears gradually, over the three metres before its distance.
    const reached = Math.min(1, Math.max(0, (distance - species.distance) / 3 + 1));
    return {
      species: species as Species,
      chance: RARITY_WEIGHT[species.rarity] * species.baits[baitId] * reached * (spot?.favours.includes(species.id) ? FAVOURITE : 1),
    };
  });
}

type Tempting = Pick<Setup, "appeal" | "size">;

/** Decides on the server what will bite. `random` returns 0..1. */
export function rollBite(
  bait: Bait,
  { appeal, size }: Tempting,
  distance: number,
  random: () => number,
  spot?: FishingSpot,
): Bite {
  const chances = biteChances(bait.id as BaitId, distance, spot);
  let ticket = random() * chances.reduce((sum, { chance }) => sum + chance, 0);
  const winner =
    chances.find(({ chance }) => (ticket -= chance) < 0) ?? chances[0];

  // Most specimens are small. Far from the dock, or with a big hook, less so.
  const [min, max] = winner.species.weight;
  const share = random() ** (2.6 - Math.min(0.8, distance / 25) - size * 1.2);
  return {
    species: winner.species,
    grams: Math.round(min + (max - min) * share),
    delay: Math.round((3500 + random() * 7500) / appeal),
  };
}

/** Chance that something attacks a lure on each metre of its way back. */
const ATTACK_PER_METRE = 0.15;
/** Closer than this, a fish would be landed before it fights. */
const NEAREST_ATTACK = 4;
const LIFT_DISTANCE = 1.8;
const STEP = 0.25;

export interface Attack {
  species: Species;
  grams: number;
  /** Metres reeled before the attack. Null when nothing attacks this time. */
  after: number | null;
}

/**
 * Metres that a lure swims from where it fell towards the player, until it
 * reaches the dock or is lifted out of the water.
 */
export function retrieveLength(
  from: Point,
  to: Point,
  isFishable: (x: number, z: number) => boolean,
): number {
  const distance = Math.hypot(from[0] - to[0], from[1] - to[1]);
  let length = 0;
  while (length + STEP < distance - LIFT_DISTANCE) {
    const share = (length + STEP) / distance;
    if (!isFishable(to[0] + (from[0] - to[0]) * share, to[1] + (from[1] - to[1]) * share)) break;
    length += STEP;
  }
  return length;
}

/** Decides on the server whether a lure is attacked on its way back, and by what. */
export function rollAttack(
  bait: Bait,
  setup: Tempting,
  distance: number,
  length: number,
  random: () => number,
  spot?: FishingSpot,
): Attack {
  const metres = 1 + Math.log(1 - random()) / Math.log(1 - ATTACK_PER_METRE);
  const after = Math.round(metres * 100) / 100;
  const isAttacked = after <= length && distance - after >= NEAREST_ATTACK;
  const { species, grams } = rollBite(bait, setup, isAttacked ? distance - after : distance, random, spot);
  return { species, grams, after: isAttacked ? after : null };
}

/** Milliseconds to strike once the float sinks. */
export const strikeWindow = (species: Species, { warning }: Pick<Setup, "warning">) =>
  Math.round((1500 - species.difficulty * 600) * warning);

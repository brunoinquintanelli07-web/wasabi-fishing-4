import {
  RARITY_WEIGHT,
  SPECIES,
  type Bait,
  type BaitId,
  type Species,
} from "./catalog.ts";

export interface Bite {
  species: Species;
  grams: number;
  /** Milliseconds from the cast to the bite. */
  delay: number;
}

/** Relative chance of each species for a bait and a distance from the dock. */
export function biteChances(baitId: BaitId, distance: number) {
  return SPECIES.map((species) => {
    // Appears gradually, over the three metres before its distance.
    const reached = Math.min(1, Math.max(0, (distance - species.distance) / 3 + 1));
    return {
      species: species as Species,
      chance: RARITY_WEIGHT[species.rarity] * species.baits[baitId] * reached,
    };
  });
}

/** Decides on the server what will bite. `random` returns 0..1. */
export function rollBite(
  bait: Bait,
  distance: number,
  random: () => number,
): Bite {
  const chances = biteChances(bait.id as BaitId, distance);
  let ticket = random() * chances.reduce((sum, { chance }) => sum + chance, 0);
  const winner =
    chances.find(({ chance }) => (ticket -= chance) < 0) ?? chances[0];

  // Most specimens are small. Far from the dock they tend to be bigger.
  const [min, max] = winner.species.weight;
  const size = random() ** (2.6 - Math.min(0.8, distance / 25));
  return {
    species: winner.species,
    grams: Math.round(min + (max - min) * size),
    delay: Math.round((3500 + random() * 7500) / bait.appeal),
  };
}

/** Milliseconds to strike once the float sinks. */
export const strikeWindow = (species: Species) =>
  Math.round(1500 - species.difficulty * 600);

import type { Rarity } from "@/features/game/catalog";

export interface DiaryEntry {
  id: string;
  name: string;
  rarity: Rarity;
  /** Null until the player catches one. */
  found: {
    scientificName: string;
    illustration: string;
    count: number;
    /** Weight of the heaviest one. */
    bestGrams: number;
  } | null;
}

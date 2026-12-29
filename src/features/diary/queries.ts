import "server-only";
import { illustrationOf, SPECIES } from "@/features/game/catalog";
import { createClient } from "@/lib/supabase/server";
import type { DiaryEntry } from "./types";

/** Every species of the game with what the player has done with it. */
export async function getDiary(playerId: string): Promise<DiaryEntry[]> {
  const supabase = await createClient();
  return Promise.all(
    SPECIES.map(async ({ id, name, scientificName, rarity }) => {
      // Sold fish count too: the diary never forgets a catch.
      const { data, count, error } = await supabase
        .from("catches")
        .select("weight_grams", { count: "exact" })
        .eq("player_id", playerId)
        .eq("species_id", id)
        .order("weight_grams", { ascending: false })
        .limit(1)
        .overrideTypes<{ weight_grams: number }[], { merge: false }>();
      if (error) throw new Error(`Could not load the diary: ${error.message}`);

      const best = data[0];
      return {
        id,
        name,
        rarity,
        // The browser never learns how a missing fish looks.
        found: best
          ? {
              scientificName,
              illustration: illustrationOf(id),
              count: count ?? 1,
              bestGrams: best.weight_grams,
            }
          : null,
      };
    }),
  );
}

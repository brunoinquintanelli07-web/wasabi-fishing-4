import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Catch, RankedPlayer } from "./types";

export async function getRanking(): Promise<RankedPlayer[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, points")
    .order("points", { ascending: false })
    .order("username")
    .overrideTypes<Omit<RankedPlayer, "position">[], { merge: false }>();
  if (error) throw new Error(`Could not load the ranking: ${error.message}`);

  return data.map((player) => ({
    ...player,
    position:
      player.points > 0
        ? data.findIndex((other) => other.points === player.points) + 1
        : null,
  }));
}

interface CatchRow {
  id: number;
  weight_grams: number;
  value: number;
  sold_at: string | null;
  lost_at: string | null;
  caught_at: string;
  player: { username: string };
  species: { name: string; illustration: string };
}

/** Newest first. `before` is the id of the last catch of the previous page. */
export async function getCatches(
  limit: number,
  before?: number,
): Promise<Catch[]> {
  const supabase = await createClient();
  let query = supabase
    .from("catches")
    .select(
      "id, weight_grams, value, sold_at, lost_at, caught_at, player:profiles!inner(username), species!inner(name, illustration)",
    )
    .order("id", { ascending: false })
    .limit(limit);
  if (before) query = query.lt("id", before);

  const { data, error } = await query.overrideTypes<
    CatchRow[],
    { merge: false }
  >();
  if (error) throw new Error(`Could not load the catches: ${error.message}`);

  return data.map((row) => ({
    id: row.id,
    player: row.player.username,
    species: row.species.name,
    illustration: row.species.illustration,
    weightGrams: row.weight_grams,
    value: row.value,
    status: row.sold_at ? "sold" : row.lost_at ? "lost" : "kept",
    caughtAt: row.caught_at,
  }));
}

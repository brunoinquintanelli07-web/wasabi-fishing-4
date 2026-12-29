import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface Player {
  id: string;
  username: string;
  /** Permanent: earned by selling fish, never spent. */
  points: number;
  coins: number;
}

/** The signed-in player, or null. A session without a profile does not count. */
export const getPlayer = cache(async (): Promise<Player | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, points, coins")
    .eq("id", auth.claims.sub)
    .maybeSingle<Player>();
  if (error) throw new Error(`Could not load the profile: ${error.message}`);
  return data;
});

/** Call it at the top of every private page and server action. */
export async function requirePlayer(): Promise<Player> {
  return (await getPlayer()) ?? redirect("/login");
}

import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

let client: SupabaseClient | undefined;

/**
 * Bypasses Row Level Security. Only for game rules that the player cannot be
 * trusted with, and always with the id returned by getPlayer().
 */
export function getAdminClient(): SupabaseClient {
  // The Vercel integration may still use the older name.
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Missing environment variable SUPABASE_SECRET_KEY");
  client ??= createClient(getSupabaseConfig().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

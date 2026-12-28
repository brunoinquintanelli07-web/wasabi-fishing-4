import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

/** One client per request, acting as the signed-in player. */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, key, cookieOptions } = getSupabaseConfig();

  return createServerClient(url, key, {
    cookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. proxy.ts already refreshed
          // the session for this request.
        }
      },
    },
  });
}

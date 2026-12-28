import type { CookieOptionsWithName } from "@supabase/ssr";

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/** Read on request, not on import, so the build works without variables. */
export function getSupabaseConfig() {
  return {
    url: required("SUPABASE_URL", process.env.SUPABASE_URL),
    key: required(
      "SUPABASE_PUBLISHABLE_KEY",
      process.env.SUPABASE_PUBLISHABLE_KEY,
    ),
    // No browser client exists, so scripts never need to read the session.
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    } satisfies CookieOptionsWithName,
  };
}

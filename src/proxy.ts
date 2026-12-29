import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

/**
 * Refreshes the session cookie and sends signed-out visitors to the login page.
 * This is a first filter: private pages call requirePlayer() and API routes call
 * getPlayer().
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key, cookieOptions } = getSupabaseConfig();

  const supabase = createServerClient(url, key, {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });

  const { data } = await supabase.auth.getClaims();

  const { pathname } = request.nextUrl;
  // API routes answer 401 on their own: a redirect would return the login page.
  if (!data && pathname !== "/login" && !pathname.startsWith("/api/")) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    return redirect;
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|peces/|equipo/|lugares/|musica/).*)"],
};

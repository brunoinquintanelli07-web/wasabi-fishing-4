import { getPlayer } from "@/features/players/session";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * The song of Jere. It is commercial music, so it is not in the repository: it
 * lives in a private bucket and only a signed-in player gets a short-lived link.
 */
export async function GET() {
  if (!(await getPlayer())) return Response.json({ error: "signed-out" }, { status: 401 });
  const { data } = await getAdminClient().storage.from("canciones").createSignedUrl("lobo.mp3", 60);
  if (!data) return Response.json({ error: "no-song" }, { status: 404 });
  return Response.redirect(data.signedUrl);
}

import { LOBO_SONG, RADIO_SONGS } from "@/features/audio/songs";
import { getPlayer } from "@/features/players/session";
import { getAdminClient } from "@/lib/supabase/admin";

const STORED = new Set([...RADIO_SONGS, LOBO_SONG].filter(({ isStored }) => isStored).map(({ id }) => id));

/**
 * The songs of other authors (those of the radio and that of Jere) are not in
 * the repository: they live in a private bucket, and only a signed-in player
 * gets a short-lived link.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ song: string }> }) {
  if (!(await getPlayer())) return Response.json({ error: "signed-out" }, { status: 401 });
  const { song } = await params;
  const { data } = STORED.has(song)
    ? await getAdminClient().storage.from("canciones").createSignedUrl(`${song}.mp3`, 60)
    : { data: null };
  if (!data) return Response.json({ error: "no-song" }, { status: 404 });
  return Response.redirect(data.signedUrl);
}

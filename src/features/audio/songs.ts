export interface Song {
  id: string;
  title: string;
  /** Kept in private storage (see api/radio), not in public/musica. */
  isStored?: boolean;
}

/** The club plays its songs in a loop, so it needs their length. */
export interface ClubSong extends Song {
  bpm: number;
  bars: number;
}

/** What Radio Wasabi plays: songs by Lulu la Tora. */
export const RADIO_SONGS: Song[] = [
  { id: "joani-adventures", title: "Joani Adventures", isStored: true },
  { id: "joani-beta", title: "Joani (Beta Remix)", isStored: true },
  { id: "joani-barba", title: "Joani (Barba Remix)", isStored: true },
];

/** Original songs of the game, recorded in public/musica. See scripts/songs. */
export const CLUB_SONGS: ClubSong[] = [
  { id: "dorados", title: "Noche de dorados", bpm: 122, bars: 32 },
  { id: "anzuelo", title: "Anzuelo eléctrico", bpm: 126, bars: 32 },
];

/**
 * What Jere puts on: "Árabe", by Papichamp and ECKO, from private storage.
 * Without it, the original in public/musica stands in.
 */
export const LOBO_SONG: Song = { id: "lobo", title: "Árabe", isStored: true };
/** "Canción de El Lobo", as the file is called: that was the name of Jere. */
export const LOBO_TITLE = /canci[oó]n[\s_-]+(de[\s_-]+el|del)[\s_-]+lobo/i;

export async function fetchSong({ id, isStored }: Song): Promise<ArrayBuffer> {
  if (isStored) {
    const stored = await fetch(`/api/radio/${id}`).catch(() => null);
    if (stored?.ok) return stored.arrayBuffer();
  }
  // Of the stored ones, only that of Jere has a stand-in here.
  const response = await fetch(`/musica/${id}.mp3`);
  if (!response.ok) throw new Error(`Could not load the song ${id}: ${response.status}`);
  return response.arrayBuffer();
}

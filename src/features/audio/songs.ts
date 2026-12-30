/** Original songs of the game, recorded in public/musica. See scripts/songs. */
export interface Song {
  id: string;
  title: string;
  bpm: number;
  bars: number;
}

export const RADIO_SONGS: Song[] = [
  { id: "tarde", title: "Tarde en el muelle", bpm: 92, bars: 32 },
  { id: "candombe", title: "Candombe del bagre", bpm: 112, bars: 40 },
  { id: "lofi", title: "Neblina wasabi", bpm: 78, bars: 24 },
];

export const CLUB_SONGS: Song[] = [
  { id: "dorados", title: "Noche de dorados", bpm: 122, bars: 32 },
  { id: "anzuelo", title: "Anzuelo eléctrico", bpm: 126, bars: 32 },
];

/**
 * What Jere puts on: "Árabe", by Papichamp and ECKO, from private storage (see
 * api/radio/lobo). Without it, the original in public/musica stands in.
 */
export const LOBO_SONG: Song = { id: "lobo", title: "Árabe", bpm: 124, bars: 32 };
/** "Canción de El Lobo", as the file is called: that was the name of Jere. */
export const LOBO_TITLE = /canci[oó]n[\s_-]+(de[\s_-]+el|del)[\s_-]+lobo/i;

export async function fetchSong({ id }: Song): Promise<ArrayBuffer> {
  if (id === LOBO_SONG.id) {
    const stored = await fetch("/api/radio/lobo").catch(() => null);
    if (stored?.ok) return stored.arrayBuffer();
  }
  const response = await fetch(`/musica/${id}.mp3`);
  if (!response.ok) throw new Error(`Could not load the song ${id}: ${response.status}`);
  return response.arrayBuffer();
}

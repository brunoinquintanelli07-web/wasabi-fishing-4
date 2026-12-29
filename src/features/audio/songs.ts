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
 * What El Lobo puts on. A player who adds to the radio a song called "número
 * cuatro" hears that one: it stays in their browser, the game does not carry it.
 */
export const LOBO_SONG: Song = { id: "lobo", title: "Aullido en el muelle", bpm: 124, bars: 32 };
export const LOBO_TITLE = /n[uú]mero[\s_-]*(cuatro|4)\b/i;

export async function fetchSong({ id }: Song): Promise<ArrayBuffer> {
  const response = await fetch(`/musica/${id}.mp3`);
  if (!response.ok) throw new Error(`Could not load the song ${id}: ${response.status}`);
  return response.arrayBuffer();
}

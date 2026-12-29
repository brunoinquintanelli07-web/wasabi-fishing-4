import { CLUB_SONGS, RADIO_SONGS, renderSong, type Song } from "./composer";
import { listOwnSongs, type OwnSong } from "./library";

interface Position {
  x: number;
  y: number;
  z: number;
}

export interface RadioView {
  isOn: boolean;
  /** Song that sounds or that will sound. */
  current: string;
  tracks: { id: string; title: string; isOwn: boolean }[];
}

type Track = { id: string; title: string } & ({ song: Song } | { own: OwnSong });

const songTrack = (song: Song): Track => ({ id: song.id, title: song.title, song });

/** One source of music somewhere in the scene. */
class Speaker {
  readonly tone: BiquadFilterNode;
  readonly volume: GainNode;
  private readonly context: AudioContext;
  private source: AudioBufferSourceNode | null = null;
  /** Grows with each request, so that a slow one does not replace a newer one. */
  private turn = 0;
  startedAt = 0;

  constructor(context: AudioContext, { x, y, z }: Position, reach: number) {
    this.context = context;
    this.tone = context.createBiquadFilter();
    this.tone.type = "lowpass";
    this.volume = context.createGain();
    const panner = new PannerNode(context, {
      panningModel: "HRTF", distanceModel: "inverse", refDistance: reach, rolloffFactor: 1.6,
      positionX: x, positionY: y, positionZ: z,
    });
    this.tone.connect(this.volume).connect(panner).connect(context.destination);
  }

  async play(load: () => Promise<AudioBuffer>, options: { loop?: boolean; onEnd?: () => void } = {}) {
    const turn = ++this.turn;
    const buffer = await load();
    if (turn !== this.turn) return;
    this.halt();
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = Boolean(options.loop);
    source.onended = () => {
      if (turn === this.turn) options.onEnd?.();
    };
    source.connect(this.tone);
    source.start();
    this.source = source;
    this.startedAt = this.context.currentTime;
  }

  stop() {
    this.turn++;
    this.halt();
  }

  private halt() {
    if (!this.source) return;
    this.source.onended = null;
    this.source.stop();
    this.source.disconnect();
    this.source = null;
  }
}

interface SoundPlaces {
  radio: Position;
  club: Position;
  isInClub: (x: number, z: number) => boolean;
  isIndoors: (x: number, z: number) => boolean;
}

/** Radio Wasabi and the club: what plays, where from and how far it is heard. */
export class SoundSystem {
  /** Read by the dancers and the lights on every frame. */
  readonly music = { beat: 0, level: 0.6 };
  private readonly places: SoundPlaces;
  private context: AudioContext | null = null;
  private radio: Speaker | null = null;
  private club: Speaker | null = null;
  private clubSong = 0;
  private isClubOn = false;
  private readonly events = new AbortController();
  private listeners = new Set<() => void>();
  private tracks: Track[] = RADIO_SONGS.map(songTrack);
  private view: RadioView;

  constructor(places: SoundPlaces) {
    this.places = places;
    this.view = { isOn: false, current: this.tracks[0].id, tracks: this.titles() };
    // Browsers only allow sound after the player does something.
    const options = { signal: this.events.signal };
    window.addEventListener("keydown", this.wake, options);
    window.addEventListener("pointerdown", this.wake, options);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) void this.context?.suspend();
      else void this.context?.resume();
    }, options);
    void this.refresh();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getView = () => this.view;

  private set(changes: Partial<RadioView>) {
    this.view = { ...this.view, ...changes };
    for (const listener of this.listeners) listener();
  }

  private titles = () => this.tracks.map((track) => ({ id: track.id, title: track.title, isOwn: "own" in track }));

  /** Reads again the songs that the player added. */
  async refresh() {
    // Private windows may refuse the storage: the original songs still work.
    const own = await listOwnSongs().catch(() => []);
    this.tracks = [
      ...RADIO_SONGS.map(songTrack),
      ...own.map((song): Track => ({ id: `own-${song.id}`, title: song.title, own: song })),
    ];
    const isGone = !this.tracks.some(({ id }) => id === this.view.current);
    this.set({ tracks: this.titles(), ...(isGone && { current: this.tracks[0].id }) });
    if (isGone && this.view.isOn) this.playRadio();
  }

  private wake = () => {
    if (!this.context) {
      this.context = new AudioContext();
      this.radio = new Speaker(this.context, this.places.radio, 2.4);
      this.radio.tone.frequency.value = 5200;
      this.club = new Speaker(this.context, this.places.club, 4);
      if (this.view.isOn) this.playRadio();
    }
    if (this.context.state === "suspended") void this.context.resume();
  };

  // --- Radio ------------------------------------------------------------------

  toggleRadio() {
    this.set({ isOn: !this.view.isOn });
    if (this.view.isOn) this.playRadio();
    else this.radio?.stop();
  }

  choose(id: string) {
    this.set({ current: id, isOn: true });
    this.playRadio();
  }

  private playRadio() {
    const { context, radio } = this;
    const track = this.tracks.find(({ id }) => id === this.view.current);
    if (!context || !radio || !track) return;
    const load = async () =>
      "song" in track ? renderSong(track.song) : context.decodeAudioData(await track.own.file.arrayBuffer());
    radio.play(load, { onEnd: this.nextTrack }).catch((error) => {
      console.error(error);
      this.nextTrack();
    });
  }

  nextTrack = () => {
    const index = this.tracks.findIndex(({ id }) => id === this.view.current);
    const next = this.tracks[(index + 1) % this.tracks.length];
    // A damaged file must not leave the radio trying forever.
    if (next.id !== this.view.current) this.choose(next.id);
  };

  // --- Club -------------------------------------------------------------------

  get clubTitle() {
    return CLUB_SONGS[this.clubSong].title;
  }

  nextClubSong() {
    this.clubSong = (this.clubSong + 1) % CLUB_SONGS.length;
    this.playClub();
  }

  private playClub() {
    const song = CLUB_SONGS[this.clubSong];
    this.isClubOn = true;
    this.club?.play(() => renderSong(song), { loop: true }).catch(console.error);
  }

  /** Called on every frame with the ears of the player. */
  update(seconds: number, position: Position, heading: Position) {
    const { context, club, radio, places, music } = this;
    const { bpm } = CLUB_SONGS[this.clubSong];
    if (!context || !club || !radio || context.state !== "running") {
      music.beat = (seconds * bpm) / 60;
      return;
    }
    const { listener, currentTime } = context;
    listener.positionX.value = position.x;
    listener.positionY.value = position.y + 1.6;
    listener.positionZ.value = position.z;
    listener.forwardX.value = heading.x;
    listener.forwardZ.value = heading.z;

    const isIndoors = places.isIndoors(position.x, position.z);
    const isInClub = places.isInClub(position.x, position.z);
    // The song is only composed when somebody comes in.
    if (isIndoors && !this.isClubOn) this.playClub();
    // Walls keep the bass and take the rest.
    const soften = (param: AudioParam, value: number) => param.setTargetAtTime(value, currentTime, 0.12);
    soften(club.tone.frequency, isInClub ? 18000 : 420);
    soften(club.volume.gain, isInClub ? 0.75 : isIndoors ? 0.5 : 0.12);
    soften(radio.tone.frequency, isIndoors ? 500 : 5200);
    soften(radio.volume.gain, isIndoors ? 0.25 : 0.9);
    music.beat = club.startedAt ? ((currentTime - club.startedAt) * bpm) / 60 : (seconds * bpm) / 60;
    music.level = club.startedAt ? 1 : 0.6;
  }

  dispose() {
    this.events.abort();
    this.radio?.stop();
    this.club?.stop();
    void this.context?.close();
  }
}

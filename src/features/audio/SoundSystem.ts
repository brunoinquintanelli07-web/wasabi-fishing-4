import { EFFECTS, playReels, playWheel, type Effect } from "./effects";
import { listOwnSongs, type OwnSong } from "./library";
import { createOutput } from "./output";
import { CLUB_SONGS, fetchSong, LOBO_SONG, LOBO_TITLE, RADIO_SONGS, type Song } from "./songs";

interface Position {
  x: number;
  y: number;
  z: number;
}

export interface RadioView {
  isOn: boolean;
  /** 0..1, for everything that sounds. */
  volume: number;
  isMuted: boolean;
  /** Song that sounds or that will sound. */
  current: string;
  /** `isReserved` marks the song that only Jere puts on. */
  tracks: { id: string; title: string; isOwn: boolean; isReserved: boolean }[];
  /** While Jere has the radio: seconds left, and nobody else changes it. */
  lock: number | null;
  /** The song that he put on. */
  locked: string | null;
}

type Track = { id: string; title: string } & ({ song: Song } | { own: OwnSong });

const songTrack = (song: Song): Track => ({ id: song.id, title: song.title, song });
/** A song of the player that is kept for his event. */
const isReserved = (track: Track) => "own" in track && LOBO_TITLE.test(track.title);
const HOWL = "/sonidos/aullido.mp3";

const VOLUME_KEY = "wasabi-volume";
const DEFAULT_VOLUME = 0.8;

/** What the player left the last time. Private windows may refuse the storage. */
function loadVolume(): Pick<RadioView, "volume" | "isMuted"> {
  try {
    const { volume, isMuted } = JSON.parse(localStorage.getItem(VOLUME_KEY) ?? "{}");
    return { volume: volume >= 0 && volume <= 1 ? volume : DEFAULT_VOLUME, isMuted: isMuted === true };
  } catch {
    return { volume: DEFAULT_VOLUME, isMuted: false };
  }
}

/** Puts the ears where the player is. Firefox only has the old methods. */
function moveListener(listener: AudioListener, { x, y, z }: Position, heading: Position) {
  if (!listener.positionX) {
    listener.setPosition(x, y, z);
    listener.setOrientation(heading.x, 0, heading.z, 0, 1, 0);
    return;
  }
  listener.positionX.value = x;
  listener.positionY.value = y;
  listener.positionZ.value = z;
  listener.forwardX.value = heading.x;
  listener.forwardZ.value = heading.z;
}

/** One source of music somewhere in the scene. */
class Speaker {
  readonly tone: BiquadFilterNode;
  readonly volume: GainNode;
  private readonly context: AudioContext;
  private source: AudioBufferSourceNode | null = null;
  private readonly panner: PannerNode;
  /** Grows with each request, so that a slow one does not replace a newer one. */
  private turn = 0;
  startedAt = 0;

  constructor(context: AudioContext, output: AudioNode, { x, y, z }: Position, reach: number) {
    this.context = context;
    this.tone = context.createBiquadFilter();
    this.tone.type = "lowpass";
    this.volume = context.createGain();
    this.panner = new PannerNode(context, {
      panningModel: "HRTF", distanceModel: "inverse", refDistance: reach, rolloffFactor: 1,
      positionX: x, positionY: y, positionZ: z,
    });
    this.tone.connect(this.volume).connect(this.panner).connect(output);
  }

  moveTo({ x, y, z }: { x: number; y: number; z: number }) {
    // Firefox only has the old method.
    if (!this.panner.positionX) {
      this.panner.setPosition(x, y, z);
      return;
    }
    this.panner.positionX.value = x;
    this.panner.positionY.value = y;
    this.panner.positionZ.value = z;
  }

  async play(load: () => Promise<AudioBuffer>, options: { loopSeconds?: number; onEnd?: () => void } = {}) {
    const turn = ++this.turn;
    const buffer = await load();
    if (turn !== this.turn) return;
    this.halt();
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    if (options.loopSeconds) {
      source.loop = true;
      // Files may end with a little silence.
      source.loopEnd = Math.min(options.loopSeconds, buffer.duration);
    }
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
  private master: GainNode | null = null;
  private radio: Speaker | null = null;
  private club: Speaker | null = null;
  private voice: Speaker | null = null;
  /** What the radio was doing before Jere took it. */
  private taken: { current: string; isOn: boolean } | null = null;
  private lobo: Track = songTrack(LOBO_SONG);
  private clubSong = 0;
  private isClubOn = false;
  /** Songs that failed one after the other. */
  private failures = 0;
  private readonly events = new AbortController();
  private listeners = new Set<() => void>();
  private tracks: Track[] = RADIO_SONGS.map(songTrack);
  private view: RadioView;

  constructor(places: SoundPlaces) {
    this.places = places;
    this.view = { isOn: true, ...loadVolume(), current: this.tracks[0].id, tracks: this.titles(), lock: null, locked: null };
    // Browsers only allow sound after the player does something.
    const options = { signal: this.events.signal };
    // Touch screens only count it when the finger leaves.
    for (const event of ["keydown", "pointerdown", "pointerup", "click"]) {
      window.addEventListener(event, this.wake, options);
    }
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

  private titles = () =>
    this.tracks.map((track) => ({ id: track.id, title: track.title, isOwn: "own" in track, isReserved: isReserved(track) }));

  /** Reads again the songs that the player added. */
  async refresh() {
    // Private windows may refuse the storage: the original songs still work.
    const own = await listOwnSongs().catch(() => []);
    this.tracks = [
      ...RADIO_SONGS.map(songTrack),
      ...own.map((song): Track => ({ id: `own-${song.id}`, title: song.title, own: song })),
    ];
    // While Jere plays, a song that he wants can arrive.
    if (this.taken) {
      this.set({ tracks: this.titles() });
      if (this.pickLoboSong()) this.playRadio();
      return;
    }
    const isGone = !this.tracks.some(({ id }) => id === this.view.current);
    this.set({ tracks: this.titles(), ...(isGone && { current: this.tracks[0].id }) });
    if (isGone && this.view.isOn) this.playRadio();
  }

  private wake = () => {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = createOutput(this.context);
      this.applyVolume();
      this.radio = new Speaker(this.context, this.master, this.places.radio, 5);
      this.radio.tone.frequency.value = 5200;
      this.club = new Speaker(this.context, this.master, this.places.club, 4);
      this.voice = new Speaker(this.context, this.master, this.places.club, 6);
      if (this.view.isOn) this.playRadio();
    }
    if (this.context.state !== "running") void this.context.resume();
  };

  // --- Volume -----------------------------------------------------------------

  setVolume(volume: number) {
    this.set({ volume, isMuted: false });
    this.applyVolume();
  }

  toggleMute() {
    this.set({ isMuted: !this.view.isMuted });
    this.applyVolume();
  }

  private applyVolume() {
    const { volume, isMuted } = this.view;
    if (this.context) this.master?.gain.setTargetAtTime(isMuted ? 0 : volume, this.context.currentTime, 0.03);
    try {
      localStorage.setItem(VOLUME_KEY, JSON.stringify({ volume, isMuted }));
    } catch {
      // It is only kept until the page is closed.
    }
  }

  // --- Effects ----------------------------------------------------------------

  effect(name: Effect) {
    if (this.master) EFFECTS[name](this.master);
  }

  playWheel(seconds: number, pegs: number, slowdown: number) {
    if (this.master) playWheel(this.master, seconds, pegs, slowdown);
  }

  playReels(seconds: number) {
    if (this.master) playReels(this.master, seconds);
  }

  /** The howl of Jere, from where he is. */
  howl(position: Position) {
    const { context, voice } = this;
    if (!context || !voice) return;
    voice.moveTo(position);
    voice.play(async () => {
      const response = await fetch(HOWL);
      if (!response.ok) throw new Error(`Could not load the howl: ${response.status}`);
      return context.decodeAudioData(await response.arrayBuffer());
    }).catch(console.error);
  }

  // --- Jere at the radio -----------------------------------------------------

  /** His song, over and over: nobody changes it until `unlockRadio`. */
  lockRadio() {
    this.taken ??= { current: this.view.current, isOn: this.view.isOn };
    this.pickLoboSong();
    this.set({ isOn: true });
    this.playRadio();
  }

  unlockRadio() {
    if (!this.taken) return;
    const { current, isOn } = this.taken;
    this.taken = null;
    const isThere = this.tracks.some(({ id }) => id === current);
    this.set({ current: isThere ? current : this.tracks[0].id, isOn, lock: null, locked: null });
    if (isOn) this.playRadio();
    else this.radio?.stop();
  }

  /** Once a second is enough: the panel and the screen show it. */
  setLock(seconds: number | null) {
    if (seconds !== this.view.lock) this.set({ lock: seconds });
  }

  /** The player's copy of his song if they added it, or the original. True if it changed. */
  private pickLoboSong(): boolean {
    const own = this.tracks.find(isReserved);
    const next = own ?? songTrack(LOBO_SONG);
    const isNew = next.id !== this.view.locked;
    this.lobo = next;
    this.set({ locked: next.id });
    return isNew;
  }

  // --- Radio ------------------------------------------------------------------

  toggleRadio() {
    if (this.taken) return;
    this.set({ isOn: !this.view.isOn });
    if (this.view.isOn) this.playRadio();
    else this.radio?.stop();
  }

  choose(id: string) {
    const track = this.tracks.find((it) => it.id === id);
    if (this.taken || !track || isReserved(track)) return;
    this.set({ current: id, isOn: true });
    this.playRadio();
  }

  private playRadio() {
    const { context, radio } = this;
    const track = this.taken ? this.lobo : this.tracks.find(({ id }) => id === this.view.current);
    if (!context || !radio || !track) return;
    const load = async () => {
      const data = await ("song" in track ? fetchSong(track.song) : track.own.file.arrayBuffer());
      const buffer = await context.decodeAudioData(data);
      this.failures = 0;
      return buffer;
    };
    const options = this.taken ? { loopSeconds: Infinity } : { onEnd: this.nextTrack };
    radio.play(load, options).catch((error) => {
      console.error(error);
      if (this.taken) return;
      // Without a connection every song fails: the radio must not try forever.
      if (++this.failures < this.tracks.length) this.nextTrack();
      else this.toggleRadio();
    });
  }

  nextTrack = () => {
    const list = this.tracks.filter((track) => !isReserved(track));
    const index = list.findIndex(({ id }) => id === this.view.current);
    const next = list[(index + 1) % list.length];
    this.choose(next.id);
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
    const { context, club } = this;
    if (!context || !club) return;
    this.isClubOn = true;
    const load = async () => context.decodeAudioData(await fetchSong(song));
    club.play(load, { loopSeconds: (song.bars * 4 * 60) / song.bpm }).catch(console.error);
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
    moveListener(listener, { x: position.x, y: position.y + 1.6, z: position.z }, heading);

    const isIndoors = places.isIndoors(position.x, position.z);
    const isInClub = places.isInClub(position.x, position.z);
    // The song is only downloaded when somebody comes in.
    if (isIndoors && !this.isClubOn) this.playClub();
    // Walls keep the bass and take the rest.
    const soften = (param: AudioParam, value: number) => param.setTargetAtTime(value, currentTime, 0.12);
    soften(club.tone.frequency, isInClub ? 18000 : 420);
    soften(club.volume.gain, isInClub ? 0.75 : isIndoors ? 0.5 : 0.12);
    soften(radio.tone.frequency, isIndoors ? 500 : 5200);
    soften(radio.volume.gain, isIndoors ? 0.3 : 0.9);
    music.beat = club.startedAt ? ((currentTime - club.startedAt) * bpm) / 60 : (seconds * bpm) / 60;
    music.level = club.startedAt ? 1 : 0.6;
  }

  dispose() {
    this.events.abort();
    this.radio?.stop();
    this.club?.stop();
    this.voice?.stop();
    void this.context?.close();
  }
}

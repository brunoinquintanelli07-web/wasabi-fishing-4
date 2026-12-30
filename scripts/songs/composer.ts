/**
 * Original songs of the game, written as notes. Playing thousands of notes at
 * once is too much for the browser of a player, so `render.ts` records them to
 * public/musica and the game only plays those files.
 */
export interface Song {
  id: string;
  title: string;
  bpm: number;
  bars: number;
  play: (band: Band) => void;
}

const RATE = 44100;

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Instruments. Times are in beats and notes are MIDI numbers. */
class Band {
  private readonly context: OfflineAudioContext;
  private readonly beat: number;
  private readonly noise: AudioBuffer;
  private readonly out: AudioNode;
  private readonly room: AudioNode;
  readonly beats: number;

  constructor(context: OfflineAudioContext, song: Song) {
    this.context = context;
    this.beat = 60 / song.bpm;
    this.beats = song.bars * 4;
    this.out = context.destination;

    this.noise = context.createBuffer(1, RATE, RATE);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    // Short room
    const echo = context.createBuffer(1, RATE * 1.4, RATE);
    const tail = echo.getChannelData(0);
    for (let i = 0; i < tail.length; i++) tail[i] = (Math.random() * 2 - 1) * (1 - i / tail.length) ** 3.5;
    const reverb = context.createConvolver();
    reverb.buffer = echo;
    const wet = context.createGain();
    wet.gain.value = 0.22;
    wet.connect(reverb).connect(this.out);
    this.room = wet;
  }

  private voice(at: number, volume: number, attack: number, seconds: number, wet = true) {
    const time = at * this.beat;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + seconds);
    gain.connect(this.out);
    if (wet) gain.connect(this.room);
    return { gain, time, end: time + attack + seconds + 0.02 };
  }

  private tone(type: OscillatorType, frequency: number, time: number, end: number, to: AudioNode, detune = 0) {
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    oscillator.connect(to);
    oscillator.start(time);
    oscillator.stop(end);
    return oscillator;
  }

  private hiss(at: number, volume: number, seconds: number, type: BiquadFilterType, frequency: number, q = 0.8, wet = false) {
    const { gain, time, end } = this.voice(at, volume, 0.001, seconds, wet);
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    source.connect(filter).connect(gain);
    source.start(time, (at * 0.37) % 0.9);
    source.stop(end);
  }

  kick(at: number, volume = 0.9, deep = 46) {
    const { gain, time, end } = this.voice(at, volume, 0.002, 0.32, false);
    const drum = this.tone("sine", 150, time, end, gain);
    drum.frequency.setValueAtTime(150, time);
    drum.frequency.exponentialRampToValueAtTime(deep, time + 0.09);
    this.hiss(at, volume * 0.12, 0.012, "highpass", 2500);
  }
  snare(at: number, volume = 0.35) {
    this.hiss(at, volume, 0.16, "bandpass", 1900, 0.7, true);
    const { gain, time, end } = this.voice(at, volume * 0.6, 0.001, 0.09);
    this.tone("triangle", 190, time, end, gain);
  }
  clap(at: number, volume = 0.4) {
    for (const late of [0, 0.022, 0.045]) this.hiss(at + late, volume * 0.7, late ? 0.13 : 0.02, "bandpass", 1500, 1.4, true);
  }
  rim(at: number, volume = 0.25) {
    const { gain, time, end } = this.voice(at, volume, 0.001, 0.035);
    this.tone("square", 1650, time, end, gain);
    this.hiss(at, volume * 0.5, 0.02, "bandpass", 3200, 3);
  }
  hat(at: number, volume = 0.12, open = false) {
    this.hiss(at, volume, open ? 0.2 : 0.035, "highpass", 8200);
  }
  shaker(at: number, volume = 0.07) {
    this.hiss(at, volume, 0.06, "bandpass", 6200, 1.2);
  }
  /** Hand drums of candombe: a tuned skin with a slap. */
  skin(at: number, frequency: number, volume: number, seconds: number) {
    const { gain, time, end } = this.voice(at, volume, 0.001, seconds);
    const drum = this.tone("sine", frequency, time, end, gain);
    drum.frequency.setValueAtTime(frequency * 1.45, time);
    drum.frequency.exponentialRampToValueAtTime(frequency, time + 0.035);
    this.hiss(at, volume * 0.3, 0.02, "bandpass", frequency * 7, 1);
  }

  bass(at: number, note: number, length: number, volume = 0.4, bright = 420) {
    const { gain, time, end } = this.voice(at, volume, 0.008, length * this.beat, false);
    const filter = this.context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(bright * 2.4, time);
    filter.frequency.exponentialRampToValueAtTime(bright * 0.6, time + 0.22);
    filter.connect(gain);
    this.tone("sawtooth", hertz(note), time, end, filter);
    this.tone("sine", hertz(note), time, end, filter);
  }
  /** Nylon string: bright at first and soon round. */
  pluck(at: number, note: number, volume = 0.2, seconds = 1.1) {
    const { gain, time, end } = this.voice(at, volume, 0.003, seconds);
    const filter = this.context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(hertz(note) * 7, time);
    filter.frequency.exponentialRampToValueAtTime(hertz(note) * 1.6, time + 0.25);
    filter.connect(gain);
    this.tone("triangle", hertz(note), time, end, filter);
    this.tone("sawtooth", hertz(note), time, end, filter, 4);
  }
  /** Electric piano: a tine that rings over the note. */
  keys(at: number, note: number, length: number, volume = 0.12) {
    const { gain, time, end } = this.voice(at, volume, 0.006, length * this.beat + 0.35);
    const carrier = this.tone("sine", hertz(note), time, end, gain);
    const depth = this.context.createGain();
    depth.gain.setValueAtTime(hertz(note) * 1.6, time);
    depth.gain.exponentialRampToValueAtTime(hertz(note) * 0.08, time + 0.5);
    this.tone("sine", hertz(note) * 2, time, end, depth);
    depth.connect(carrier.frequency);
    this.tone("sine", hertz(note), time, end, gain, 7);
  }
  bell(at: number, note: number, volume = 0.1, seconds = 1.2) {
    const { gain, time, end } = this.voice(at, volume, 0.002, seconds);
    this.tone("sine", hertz(note), time, end, gain);
    const { gain: high } = this.voice(at, volume * 0.35, 0.001, seconds * 0.25);
    this.tone("sine", hertz(note) * 4, time, end, high);
  }
  /** A voice that slides up to its note and falls at the end, like a wolf. */
  awoo(at: number, note: number, length: number, volume = 0.14) {
    const seconds = length * this.beat;
    const { gain, time, end } = this.voice(at, volume, 0.12, seconds);
    for (const [type, detune] of [["sine", 0], ["triangle", 9]] as const) {
      const voice = this.tone(type, hertz(note), time, end, gain, detune);
      voice.frequency.setValueAtTime(hertz(note - 7), time);
      voice.frequency.exponentialRampToValueAtTime(hertz(note), time + seconds * 0.3);
      voice.frequency.setValueAtTime(hertz(note), time + seconds * 0.7);
      voice.frequency.exponentialRampToValueAtTime(hertz(note - 3), time + seconds);
    }
  }
  pad(at: number, notes: number[], length: number, volume = 0.05, bright = 900) {
    const { gain, time, end } = this.voice(at, volume, 0.25, length * this.beat);
    const filter = this.context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = bright;
    filter.connect(gain);
    for (const note of notes) {
      for (const detune of [-9, 8]) this.tone("sawtooth", hertz(note), time, end, filter, detune);
    }
  }
}

/** Calls `play` for each step of a pattern such as "x..x..x.". Capitals are louder. */
function pattern(steps: string, from: number, length: number, play: (at: number, accent: number) => void) {
  const step = length / steps.length;
  [...steps].forEach((mark, i) => {
    if (mark === "x") play(from + i * step, 0.75);
    else if (mark === "X") play(from + i * step, 1);
  });
}

/** Melodies as [beat, note] pairs inside a phrase. */
type Phrase = [beat: number, note: number][];

const DORADOS: Song = {
  id: "dorados", title: "Noche de dorados", bpm: 122, bars: 32,
  play(band) {
    const chords = [[45, 60, 64, 67, 71], [41, 60, 64, 65, 69], [48, 59, 64, 67, 72], [43, 59, 62, 67, 71]];
    const hook: Phrase = [[0, 76], [0.75, 79], [1.5, 81], [2.5, 79], [3, 76], [4.75, 74], [5.5, 76], [8, 76], [8.75, 79], [9.5, 84], [10.5, 81], [11, 79], [12.75, 83], [13.5, 79]];
    for (let bar = 0; bar < 32; bar++) {
      const at = bar * 4;
      const [root, ...rest] = chords[Math.floor(bar / 2) % 4];
      const isBreak = bar >= 14 && bar < 16;
      for (let beat = 0; beat < 4; beat++) {
        if (!isBreak) band.kick(at + beat, 1);
        band.hat(at + beat + 0.5, 0.17, true);
        pattern("x.xx", at + beat, 1, (time) => band.hat(time, 0.06));
        for (const off of [0.5, 0.75]) band.bass(at + beat + off, root - (off > 0.6 ? 0 : 12) + 0, 0.3, 0.42, 520);
      }
      pattern(isBreak ? "xxxxxxXX" : ".X.X", at, 4, (time, accent) => band.clap(time, 0.34 * accent));
      pattern("..X..X..x.X..X..", at, 4, (time, accent) => rest.forEach((note) => band.keys(time, note, 0.25, 0.08 * accent)));
      if (bar >= 8) band.pad(at, rest, 4, 0.02, 1500);
    }
    for (const part of [4, 5, 6, 7]) for (const [beat, note] of hook) band.pluck(part * 16 + beat, note, 0.24, 0.5);
  },
};

const ANZUELO: Song = {
  id: "anzuelo", title: "Anzuelo eléctrico", bpm: 126, bars: 32,
  play(band) {
    const roots = [38, 38, 41, 36];
    const chords = [[57, 62, 65], [57, 62, 65], [57, 60, 65], [55, 60, 64]];
    for (let bar = 0; bar < 32; bar++) {
      const at = bar * 4;
      const index = Math.floor(bar / 2) % 4;
      const isBreak = bar % 16 >= 14;
      for (let beat = 0; beat < 4; beat++) {
        if (!isBreak) band.kick(at + beat, 1, 44);
        band.hat(at + beat + 0.5, 0.2, true);
      }
      pattern(".X.X", at, 4, (time) => band.clap(time, 0.3));
      pattern("x.xxx.xxx.xxx.xx", at, 4, (time) => band.shaker(time, 0.07));
      pattern("..xX..xX..xX.xxX", at, 4, (time, accent) => band.bass(time, roots[index], 0.24, 0.5 * accent, 340 + (bar % 8) * 90));
      if (bar >= 4) {
        const notes = chords[index];
        // Arpeggio that climbs and falls over sixteenths
        for (let i = 0; i < 16; i++) band.pluck(at + i / 4, notes[(i * 2 + bar) % 3] + 12 * (1 + ((i + bar) % 5 === 0 ? 1 : 0)), 0.1, 0.22);
      }
      if (bar % 4 === 0) band.pad(at, chords[index], 15, 0.024, 1100);
    }
  },
};

const LOBO: Song = {
  id: "lobo", title: "Aullido en el muelle", bpm: 124, bars: 32,
  play(band) {
    const chords = [[40, 59, 64, 67], [36, 60, 64, 67], [43, 59, 62, 67], [38, 57, 62, 66]];
    const riff: Phrase = [[0, 71], [0.75, 74], [1.5, 76], [2.5, 74], [3.25, 71], [4, 67], [5.5, 69], [6.25, 71], [8, 71], [8.75, 74], [9.5, 79], [10.5, 76], [11.25, 74], [12, 71], [13.5, 69], [14.25, 67]];
    for (let bar = 0; bar < 32; bar++) {
      const at = bar * 4;
      const [root, ...rest] = chords[bar % 4];
      for (let beat = 0; beat < 4; beat++) {
        band.kick(at + beat, 0.95, 45);
        band.hat(at + beat + 0.5, 0.16, true);
        band.bass(at + beat + 0.5, root + (beat === 3 ? 12 : 0), 0.34, 0.45, 430);
      }
      pattern(".X.X", at, 4, (time) => band.clap(time, 0.3));
      pattern("xxxxxxxxxxxxxxxx", at, 4, (time) => band.shaker(time, 0.05));
      pattern("..x..x....x..x.x", at, 4, (time) => rest.forEach((note) => band.keys(time, note, 0.3, 0.07)));
      if (bar >= 16) band.pad(at, rest, 4, 0.02, 1300);
    }
    // Howls that answer the riff.
    for (const part of [1, 3, 5, 7]) for (const [beat, note] of riff) band.pluck(part * 16 + beat, note, 0.22, 0.45);
    for (let part = 0; part < 8; part += 2) {
      band.awoo(part * 16 + 1, 76, 5);
      band.awoo(part * 16 + 9, 79, 5);
    }
  },
};

/** The club plays its songs in a loop, so their end continues at the beginning. */
export const SONGS: (Song & { isLoop?: boolean })[] = [
  { ...DORADOS, isLoop: true }, { ...ANZUELO, isLoop: true }, { ...LOBO, isLoop: true },
];

const BARS_AT_ONCE = 2;
/** Longer than any note with its echo. */
const TAIL = 10;

/** Renders a few bars at a time: all the notes together would take minutes. */
export async function renderSong(song: Song & { isLoop?: boolean }): Promise<Float32Array> {
  const seconds = (song.bars * 4 * 60) / song.bpm;
  const mix = new Float32Array(Math.ceil((seconds + (song.isLoop ? 0 : 3)) * RATE));
  for (let bar = 0; bar < song.bars; bar += BARS_AT_ONCE) {
    const [from, to] = [bar * 4, (bar + BARS_AT_ONCE) * 4];
    const length = ((to - from) * 60) / song.bpm + TAIL;
    const context = new OfflineAudioContext(1, Math.ceil(length * RATE), RATE);
    // Every instrument takes the beat first: those of other bars stay silent.
    const band = new Proxy(new Band(context, song), {
      get(target, name) {
        const value = Reflect.get(target, name);
        if (typeof value !== "function") return value;
        return (at: number, ...rest: unknown[]) => {
          if (at >= from && at < to) value.call(target, at - from, ...rest);
        };
      },
    });
    song.play(band);
    const part = (await context.startRendering()).getChannelData(0);
    const start = Math.round((from * 60 * RATE) / song.bpm);
    for (let i = 0; i < part.length; i++) {
      if (song.isLoop) mix[(start + i) % mix.length] += part[i];
      else if (start + i < mix.length) mix[start + i] += part[i];
    }
  }
  return mix;
}

/**
 * Short sounds of fishing, shops and casino, made on the spot: there are no
 * files to download nor anybody's rights. `output` sets their volume.
 */

interface Tone {
  /** Seconds from now. */
  at?: number;
  /** Hertz at the start, and at the end if it slides. */
  from: number;
  to?: number;
  seconds: number;
  volume: number;
  type?: OscillatorType;
}

function envelope(output: GainNode, at: number, seconds: number, volume: number) {
  const gain = output.context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.012, seconds / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(output);
  return gain;
}

function tone(output: GainNode, { at = 0, from, to = from, seconds, volume, type = "triangle" }: Tone) {
  const start = output.context.currentTime + at;
  const source = output.context.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, start);
  source.frequency.exponentialRampToValueAtTime(to, start + seconds);
  source.connect(envelope(output, start, seconds, volume));
  source.start(start);
  source.stop(start + seconds);
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(context: BaseAudioContext) {
  let buffer = noises.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noises.set(context, buffer);
  }
  return buffer;
}

/** A hiss through a filter that slides: water, air, cloth. */
function noise(output: GainNode, { at = 0, from, to = from, seconds, volume, filter = "lowpass" as BiquadFilterType }: Tone & { filter?: BiquadFilterType }) {
  const start = output.context.currentTime + at;
  const source = output.context.createBufferSource();
  source.buffer = noiseBuffer(output.context);
  const shape = output.context.createBiquadFilter();
  shape.type = filter;
  shape.frequency.setValueAtTime(from, start);
  shape.frequency.exponentialRampToValueAtTime(to, start + seconds);
  source.connect(shape).connect(envelope(output, start, seconds, volume));
  source.start(start);
  source.stop(start + seconds);
}

const notes = (output: GainNode, hertz: number[], step: number, seconds: number, volume: number, type?: OscillatorType) =>
  hertz.forEach((from, i) => tone(output, { at: i * step, from, seconds, volume, type }));

export const EFFECTS = {
  /** A squeaky little laugh. */
  giggle: (out: GainNode) => {
    for (const [i, from] of [880, 1100, 990, 1250, 1050].entries()) tone(out, { at: i * 0.09, from, to: from * 1.25, seconds: 0.08, volume: 0.13, type: "square" });
  },
  /** Their fist, soft as a cushion. */
  punch: (out: GainNode) => {
    tone(out, { from: 240, to: 90, seconds: 0.12, volume: 0.3, type: "sine" });
    tone(out, { at: 0.08, from: 700, to: 950, seconds: 0.09, volume: 0.1, type: "square" });
  },
  kick: (out: GainNode) => noise(out, { from: 350, to: 2200, seconds: 0.2, volume: 0.2, filter: "bandpass" }),
  bonk: (out: GainNode) => {
    tone(out, { from: 520, to: 140, seconds: 0.14, volume: 0.35 });
    noise(out, { from: 1800, to: 500, seconds: 0.07, volume: 0.2 });
  },
  /** A spring, and a voice that goes away. */
  boing: (out: GainNode) => {
    tone(out, { from: 160, to: 640, seconds: 0.16, volume: 0.22, type: "sine" });
    tone(out, { at: 0.16, from: 640, to: 320, seconds: 0.14, volume: 0.18, type: "sine" });
    tone(out, { at: 0.3, from: 320, to: 520, seconds: 0.12, volume: 0.13, type: "sine" });
    tone(out, { at: 0.12, from: 1500, to: 500, seconds: 0.7, volume: 0.07, type: "sawtooth" });
  },
  thud: (out: GainNode) => tone(out, { from: 130, to: 55, seconds: 0.13, volume: 0.28, type: "sine" }),
  /** A shy "oh, well". */
  sorry: (out: GainNode) => notes(out, [660, 550, 740], 0.14, 0.14, 0.1, "triangle"),
  poof: (out: GainNode) => {
    noise(out, { from: 3000, to: 500, seconds: 0.3, volume: 0.14 });
    tone(out, { from: 500, to: 1500, seconds: 0.18, volume: 0.08, type: "sine" });
  },
  /** Happy mouths full. */
  munch: (out: GainNode) => {
    for (let i = 0; i < 9; i++) noise(out, { at: 0.2 + i * 0.27, from: 900 + (i % 3) * 300, to: 400, seconds: 0.09, volume: 0.2, filter: "bandpass" });
    notes(out, [784, 988, 1175], 0.12, 0.3, 0.1, "sine");
  },
  /** A latch and old hinges. */
  door: (out: GainNode) => {
    tone(out, { from: 900, to: 300, seconds: 0.07, volume: 0.25, type: "square" });
    tone(out, { at: 0.14, from: 190, to: 95, seconds: 0.9, volume: 0.13, type: "sawtooth" });
    noise(out, { at: 0.14, from: 500, to: 1400, seconds: 0.8, volume: 0.08, filter: "bandpass" });
  },
  /** Leaves and a stem that snaps. */
  pick: (out: GainNode) => {
    noise(out, { from: 4200, to: 2200, seconds: 0.22, volume: 0.16, filter: "bandpass" });
    tone(out, { at: 0.12, from: 520, to: 880, seconds: 0.09, volume: 0.14 });
  },
  sip: (out: GainNode) => {
    for (const at of [0, 0.22, 0.4]) tone(out, { at, from: 260, to: 620, seconds: 0.11, volume: 0.22, type: "sine" });
  },
  /** A long breath in and a longer one out. */
  puff: (out: GainNode) => {
    noise(out, { at: 0.9, from: 500, to: 1700, seconds: 1.1, volume: 0.13, filter: "bandpass" });
    noise(out, { at: 2.7, from: 1400, to: 300, seconds: 1.6, volume: 0.16 });
  },
  /** Wavering notes while the view swims. */
  trip: (out: GainNode) => {
    for (let i = 0; i < 20; i++) {
      tone(out, { at: i * 0.5, from: 196 * (1 + (i % 4) * 0.25), to: 220 * (1 + ((i + 2) % 5) * 0.2), seconds: 1.1, volume: 0.07, type: "sine" });
    }
  },
  /** The rod cuts the air and the line leaves. */
  /** Low pulses that close in. */
  shark: (out: GainNode) => notes(out, [98, 73, 104, 69, 110, 65], 0.3, 0.26, 0.22, "sawtooth"),
  chomp: (out: GainNode) => {
    noise(out, { from: 2600, to: 220, seconds: 0.35, volume: 0.45 });
    tone(out, { from: 160, to: 40, seconds: 0.4, volume: 0.35, type: "square" });
    noise(out, { at: 0.45, from: 900, to: 200, seconds: 0.6, volume: 0.3 });
  },
  cast: (out: GainNode) => noise(out, { from: 500, to: 3200, seconds: 0.45, volume: 0.22, filter: "bandpass" }),
  splash: (out: GainNode) => {
    noise(out, { from: 2600, to: 260, seconds: 0.5, volume: 0.3 });
    tone(out, { from: 210, to: 80, seconds: 0.18, volume: 0.16, type: "sine" });
  },
  /** The float goes under twice. */
  bite: (out: GainNode) => {
    for (const at of [0, 0.19]) tone(out, { at, from: 620, to: 150, seconds: 0.15, volume: 0.4, type: "sine" });
    noise(out, { at: 0.02, from: 1800, to: 400, seconds: 0.3, volume: 0.16 });
  },
  strike: (out: GainNode) => tone(out, { from: 260, to: 780, seconds: 0.22, volume: 0.2, type: "sawtooth" }),
  reel: (out: GainNode) => noise(out, { from: 3400, seconds: 0.028, volume: 0.12, filter: "bandpass" }),
  snap: (out: GainNode) => {
    noise(out, { from: 6000, to: 1500, seconds: 0.09, volume: 0.45, filter: "highpass" });
    tone(out, { at: 0.02, from: 640, to: 70, seconds: 0.45, volume: 0.2, type: "sawtooth" });
  },
  lost: (out: GainNode) => notes(out, [294, 220], 0.16, 0.32, 0.16),
  caught: (out: GainNode) => {
    notes(out, [523, 659, 784, 1047], 0.11, 0.4, 0.18);
    noise(out, { from: 900, to: 300, seconds: 0.35, volume: 0.14 });
  },
  coins: (out: GainNode) => notes(out, [1319, 1760, 2093], 0.07, 0.28, 0.12, "sine"),
  /** The zip of the backpack. */
  zip: (out: GainNode) => noise(out, { from: 900, to: 5200, seconds: 0.26, volume: 0.14, filter: "bandpass" }),
  click: (out: GainNode) => tone(out, { from: 1100, to: 500, seconds: 0.06, volume: 0.18, type: "square" }),
  /** A little bell, like the one over the door of a shop. */
  open: (out: GainNode) => notes(out, [988, 1319], 0.09, 0.3, 0.08, "sine"),
  /** A reel of the slot machine stops. */
  stop: (out: GainNode) => {
    tone(out, { from: 180, to: 70, seconds: 0.14, volume: 0.35, type: "square" });
    noise(out, { from: 1500, to: 400, seconds: 0.08, volume: 0.2 });
  },
  win: (out: GainNode) => {
    notes(out, [523, 659, 784, 1047, 784, 1047], 0.11, 0.3, 0.16);
    noise(out, { at: 0.55, from: 4000, to: 7000, seconds: 0.5, volume: 0.1, filter: "highpass" });
  },
  jackpot: (out: GainNode) => {
    notes(out, [523, 523, 523, 659, 784, 659, 784, 1047], 0.13, 0.36, 0.18, "square");
    notes(out, [262, 330, 392, 523], 0.26, 0.6, 0.18);
    for (let i = 0; i < 10; i++) tone(out, { at: 1.05 + i * 0.09, from: 1400 + ((i * 7) % 10) * 160, seconds: 0.2, volume: 0.08, type: "sine" });
    for (const at of [0.2, 0.75, 1.3]) noise(out, { at, from: 5000, to: 800, seconds: 0.25, volume: 0.25 });
  },
  lose: (out: GainNode) => notes(out, [196, 147], 0.13, 0.35, 0.14),
};

export type Effect = keyof typeof EFFECTS;

/** Pegs hitting the pointer, slower and slower. `slowdown` is the exponent of the turn of the wheel. */
export function playWheel(output: GainNode, seconds: number, pegs: number, slowdown: number) {
  let last = -1;
  for (let peg = 1; peg < pegs; peg++) {
    const at = seconds * (1 - (1 - peg / pegs) ** (1 / slowdown));
    // Closer than this, they sound like a buzz.
    if (at - last < 0.04) continue;
    last = at;
    tone(output, { at, from: 1500, seconds: 0.03, volume: 0.05, type: "square" });
  }
}

/** When each reel stops, as a share of the whole turn. */
export const REEL_STOPS = [0.6, 0.8, 1];

/** Three reels that spin and stop one after another. */
export function playReels(output: GainNode, seconds: number) {
  for (let at = 0; at < seconds * REEL_STOPS[2]; at += 0.085) {
    tone(output, { at, from: 900 + ((at * 1000) % 3) * 140, seconds: 0.03, volume: 0.035, type: "square" });
  }
  for (const stop of REEL_STOPS) {
    const at = seconds * stop;
    tone(output, { at, from: 190, to: 70, seconds: 0.16, volume: 0.35, type: "square" });
    noise(output, { at, from: 1500, to: 400, seconds: 0.09, volume: 0.22 });
  }
}

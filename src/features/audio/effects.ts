/** Short sounds of the casino, made on the spot. `output` sets their volume. */

function beep(output: GainNode, at: number, frequency: number, seconds: number, volume: number, type: OscillatorType) {
  const { context } = output;
  const source = context.createOscillator();
  source.type = type;
  source.frequency.value = frequency;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(volume, at);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(envelope).connect(output);
  source.start(at);
  source.stop(at + seconds);
}

/** Pegs hitting the pointer, slower and slower. `slowdown` is the exponent of the turn of the wheel. */
export function playWheel(output: GainNode, seconds: number, pegs: number, slowdown: number) {
  let last = -1;
  for (let peg = 1; peg < pegs; peg++) {
    const at = seconds * (1 - (1 - peg / pegs) ** (1 / slowdown));
    // Closer than this, they sound like a buzz.
    if (at - last < 0.04) continue;
    last = at;
    beep(output, output.context.currentTime + at, 1500, 0.03, 0.05, "square");
  }
}

export function playResult(output: GainNode, isWin: boolean) {
  const notes = isWin ? [523, 659, 784, 1047] : [196, 147];
  notes.forEach((note, i) => beep(output, output.context.currentTime + i * 0.13, note, 0.35, 0.12, "triangle"));
}

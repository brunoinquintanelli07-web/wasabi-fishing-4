/** Seeded random generator: the same seed always builds the same scene. */
export function createRandom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
  };
}

export type Random = ReturnType<typeof createRandom>;

const LATTICE = 256;
const lattice = new Float32Array(LATTICE * LATTICE);
const latticeRandom = createRandom(1874);
for (let i = 0; i < lattice.length; i++) lattice[i] = latticeRandom.next();

const wrap = (value: number, period: number) =>
  ((value % period) + period) % period;

/** Value noise in 0..1 that repeats every `periodX` by `periodY` cells. */
export function noise(
  x: number,
  y: number,
  periodX = LATTICE,
  periodY = LATTICE,
): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  let fx = x - x0;
  let fy = y - y0;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const left = wrap(x0, periodX);
  const right = wrap(x0 + 1, periodX);
  const top = wrap(y0, periodY) * LATTICE;
  const bottom = wrap(y0 + 1, periodY) * LATTICE;
  const a = lattice[top + left];
  const b = lattice[top + right];
  const c = lattice[bottom + left];
  const d = lattice[bottom + right];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Layered noise in 0..1. Periods double with each octave. */
export function fbm(
  x: number,
  y: number,
  octaves: number,
  periodX = LATTICE,
  periodY = LATTICE,
): number {
  let sum = 0;
  let amplitude = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    const scale = 2 ** i;
    sum +=
      amplitude *
      noise(
        x * scale,
        y * scale,
        Math.min(LATTICE, periodX * scale),
        Math.min(LATTICE, periodY * scale),
      );
    total += amplitude;
    amplitude /= 2;
  }
  return sum / total;
}

export function smoothstep(min: number, max: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return t * t * (3 - 2 * t);
}

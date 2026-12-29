import type { GearOf, Setup, Slot } from "../gear";

/** One number of a part, as whole numbers that a player can compare. */
export interface Stat<T> {
  name: string;
  read: (part: T) => number;
  unit?: string;
  /** Fills the bar. */
  most: number;
}

const points = (value: number) => Math.round(value * 10);
const percent = (value: number) => Math.round(value * 100);

const strength = { name: "Resistencia", read: (it: { strength: number }) => points(it.strength), most: 60 };
const speed = { name: "Recogida", read: (it: { speed: number }) => points(it.speed), most: 26 };
const capacity = { name: "Tanza", read: (it: { capacity: number }) => it.capacity, unit: " m", most: 60 };
const hold = { name: "Agarre", read: (it: { hold: number }) => points(it.hold), most: 22 };

export const STATS: { [S in Slot]: Stat<GearOf[S]>[] } = {
  rod: [{ name: "Alcance", read: (it) => it.reach, unit: " m", most: 22 }, strength],
  reel: [speed, capacity],
  line: [strength, { name: "Discreción", read: (it) => percent(it.stealth) - 100, unit: " %", most: 30 }],
  hook: [hold, { name: "Tamaño", read: (it) => points(it.size * 2), most: 10 }],
  float: [
    { name: "Aviso", read: (it) => percent(it.warning) - 100, unit: " %", most: 45 },
    { name: "Atracción", read: (it) => percent(it.appeal) - 100, unit: " %", most: 35 },
    { name: "Alcance", read: (it) => it.reach, unit: " m", most: 3 },
  ],
};

/** What the whole equipment adds up to. */
export const SETUP_STATS: Stat<Setup>[] = [
  { name: "Alcance", read: (it) => it.reach, unit: " m", most: 25 },
  strength,
  speed,
  capacity,
  hold,
  { name: "Atracción", read: (it) => percent(it.appeal), unit: " %", most: 260 },
];

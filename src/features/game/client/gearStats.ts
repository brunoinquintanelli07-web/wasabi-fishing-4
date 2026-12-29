import { kilosHeld } from "../fight";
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

const strength = { name: "Aguanta", read: (it: { strength: number }) => kilosHeld(it.strength), unit: " kg", most: 165 };
const speed = { name: "Recogida", read: (it: { speed: number }) => points(it.speed), most: 28 };
const capacity = { name: "Tanza", read: (it: { capacity: number }) => it.capacity, unit: " m", most: 80 };
const hold = { name: "Agarre", read: (it: { hold: number }) => points(it.hold), most: 26 };

export const STATS: { [S in Slot]: Stat<GearOf[S]>[] } = {
  rod: [strength, { name: "Alcance", read: (it) => it.reach, unit: " m", most: 24 }],
  reel: [speed, capacity],
  line: [strength, { name: "Discreción", read: (it) => percent(it.stealth), unit: " %", most: 130 }],
  hook: [strength, hold, { name: "Tamaño", read: (it) => points(it.size * 2), most: 13 }],
  float: [
    { name: "Aviso", read: (it) => percent(it.warning), unit: " %", most: 145 },
    { name: "Atracción", read: (it) => percent(it.appeal), unit: " %", most: 155 },
    { name: "Alcance", read: (it) => it.reach, unit: " m", most: 4 },
  ],
};

export const BAIT_STATS: Stat<{ appeal: number }>[] = [
  { name: "Atracción", read: (it) => percent(it.appeal), unit: " %", most: 160 },
];

/** What the whole equipment adds up to. */
export const SETUP_STATS: Stat<Setup>[] = [
  strength,
  { name: "Alcance", read: (it) => it.reach, unit: " m", most: 28 },
  speed,
  { name: "Atracción", read: (it) => percent(it.appeal), unit: " %", most: 310 },
];

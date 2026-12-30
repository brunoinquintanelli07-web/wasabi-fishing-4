/**
 * The fight between hooking and landing a fish. It is deterministic: the browser
 * plays it and sends only when the player reeled, and the server replays the
 * same steps to know how it ended. Use only + - * / here, because other Math
 * functions may differ between browsers.
 */
import type { Species } from "./catalog.ts";
import type { FightGear } from "./gear.ts";

export const TICKS_PER_SECOND = 30;
const DT = 1 / TICKS_PER_SECOND;
/** No fight is longer than this: the fish is exhausted well before. */
export const MAX_TICKS = 180 * TICKS_PER_SECOND;

const LANDING_DISTANCE = 1.6;
/** Seconds over the limit before the line snaps. */
const SNAP_AFTER = 0.8;
/** Ticks that a hooked fish takes to pull with all its strength. */
const WARM_UP = 1.2 * TICKS_PER_SECOND;
/** Share of the pull that the line still takes after letting go. */
const DRAG = 0.6;
const SLACK_TENSION = 0.12;

export interface FightSetup {
  seed: number;
  /** Metres between the dock and the fish when it was hooked. */
  distance: number;
  grams: number;
  difficulty: Species["difficulty"];
  gear: FightGear;
  /** Tick in which a shark takes the fish, if one comes to this fight. */
  shark?: number;
}

export type FightResult = "landed" | "snapped" | "shaken" | "spooled" | "eaten";

export interface Fight {
  readonly setup: FightSetup;
  tick: number;
  distance: number;
  /** 1 is the limit of the line. */
  tension: number;
  /** 1 fresh, 0 exhausted. */
  stamina: number;
  running: boolean;
  /** 0..1, progress towards snapping and towards shaking the hook off. */
  strain: number;
  slack: number;
  result: FightResult | null;
  /** Internal: current behaviour of the fish and its random generator. */
  effort: number;
  phaseEnds: number;
  random: number;
}

function next(fight: Pick<Fight, "random">): number {
  fight.random = (fight.random + 0x6d2b79f5) >>> 0;
  let t = fight.random;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** About one fight in six has a shark around. Many fish are landed before it arrives. */
const SHARK_CHANCE = 0.16;
/** Seconds that the shark is seen coming before it strikes. */
export const SHARK_WARNING = 3.5;

/** Decided by the seed, so the server replays the same shark as the browser. */
export function sharkTick(seed: number): number | undefined {
  // Its own draws: those of the fish stay as they are.
  const draw = { random: (seed ^ 0x5a4b17e5) >>> 0 };
  if (next(draw) >= SHARK_CHANCE) return undefined;
  return Math.round((4.5 + next(draw) * 5) * TICKS_PER_SECOND);
}

/**
 * A seed for the first shark of a game: one that comes early, so that it is seen
 * before most fish can be landed. The server draws it, and the replay needs no more.
 */
export function seedWithEarlyShark(draw: () => number): number {
  for (;;) {
    const seed = draw();
    const tick = sharkTick(seed);
    if (tick !== undefined && tick <= 6 * TICKS_PER_SECOND) return seed;
  }
}

/** Pull of a fresh fish at full effort, on the scale of the strength of the gear. */
export function fishPull(grams: number, difficulty: number): number {
  const kilos = grams / 1000;
  return (0.42 + (2.9 * kilos) / (kilos + 4.5) + kilos * 0.05) * (0.8 + difficulty * 0.75);
}

export function startFight(setup: FightSetup): Fight {
  return {
    setup,
    tick: 0,
    distance: setup.distance,
    tension: 0.45,
    stamina: 1,
    running: true,
    strain: 0,
    slack: 0,
    result: null,
    effort: 0.85,
    phaseEnds: TICKS_PER_SECOND,
    random: setup.seed >>> 0,
  };
}

/** A pull this many times over the strength of the gear is still won by an average player. */
const COMFORTABLE = 1.6;

/** Grams of the heaviest fish that a player should land with some strength. */
export function heaviestCatch(strength: number, difficulty: number): number {
  let [light, heavy] = [0, 1_000_000];
  while (heavy - light > 1) {
    const middle = (light + heavy) / 2;
    if (fishPull(middle, difficulty) > strength * COMFORTABLE) heavy = middle;
    else light = middle;
  }
  return light;
}

/** What a part holds, in kilograms of a fish that fights as most do. */
export function kilosHeld(strength: number): number {
  const kilos = heaviestCatch(strength, 0.5) / 1000;
  return kilos < 10 ? Math.round(kilos) : Math.round(kilos / 5) * 5;
}

/** Whether the line gives in even when the player never reels. */
export function isTooStrong({ grams, difficulty, gear }: FightSetup): boolean {
  return fishPull(grams, difficulty) * DRAG * 0.85 > gear.strength;
}

/** Advances one tick. Reeling brings the fish closer but loads the line. */
export function stepFight(fight: Fight, reeling: boolean): void {
  if (fight.result) return;
  const { gear, grams, difficulty } = fight.setup;
  const kilos = grams / 1000;

  if (fight.tick >= fight.phaseEnds) {
    fight.running = !fight.running;
    const seconds = fight.running
      ? 0.9 + next(fight) * (0.9 + difficulty * 1.6)
      : 1.1 + next(fight) * (2.4 - difficulty * 1.1);
    fight.phaseEnds = fight.tick + Math.max(1, Math.round(seconds * TICKS_PER_SECOND));
    fight.effort = fight.running ? 0.7 + next(fight) * 0.3 : 0.12 + next(fight) * 0.16;
  }

  const awake = fight.tick < WARM_UP ? 0.35 + (0.65 * fight.tick) / WARM_UP : 1;
  const force =
    fishPull(grams, difficulty) * fight.effort * awake * (0.3 + 0.7 * fight.stamina);
  const load = force / gear.strength;
  // Reeling adds the pull of the reel; letting go leaves only the drag.
  const target = reeling ? load * 1.15 + 0.3 : load * DRAG;
  fight.tension += (target - fight.tension) * (target > fight.tension ? 3.6 : 5) * DT;

  if (reeling) {
    const grip = 1 - Math.min(0.9, fight.tension * 0.75);
    fight.distance -= gear.speed * (0.25 + grip) * DT;
  }
  if (fight.running) {
    const swim = (0.8 + difficulty * 1.5) * fight.effort * fight.stamina;
    fight.distance += swim * (reeling ? 0.35 : 1) * DT;
  }

  // The line tires the fish. Big ones last longer.
  const endurance = 5 + (16 * kilos) / (kilos + 5) + difficulty * 7;
  const effort = fight.tension > 1 ? 1 : fight.tension;
  fight.stamina -= ((0.25 + effort) / endurance) * DT * (fight.running ? 1.2 : 0.8);
  if (fight.stamina < 0) fight.stamina = 0;

  const excess = fight.tension - 1;
  fight.strain +=
    excess > 0
      ? (DT / SNAP_AFTER) * (0.6 + (excess > 0.5 ? 0.5 : excess) * 1.6)
      : -DT * 0.8;
  if (fight.strain < 0) fight.strain = 0;

  fight.slack +=
    fight.tension < SLACK_TENSION ? DT / ((3.4 - difficulty * 1.6) * gear.hold) : -DT * 1.5;
  if (fight.slack < 0) fight.slack = 0;

  fight.tick++;
  if (fight.distance <= LANDING_DISTANCE) fight.result = "landed";
  else if (fight.setup.shark !== undefined && fight.tick >= fight.setup.shark) fight.result = "eaten";
  else if (fight.strain >= 1) fight.result = "snapped";
  else if (fight.slack >= 1) fight.result = "shaken";
  else if (fight.distance > gear.capacity) fight.result = "spooled";
  else if (fight.tick >= MAX_TICKS) fight.result = "shaken";
}

/**
 * Replays a whole fight. `toggles` holds the ticks in which the player started
 * or stopped reeling, in order; the fight starts without reeling. Returns null
 * if the log is malformed or stops before the end.
 */
export function replayFight(setup: FightSetup, toggles: number[]): Fight | null {
  for (let i = 0; i < toggles.length; i++) {
    const tick = toggles[i];
    if (!Number.isInteger(tick) || tick < 0 || tick > MAX_TICKS) return null;
    if (i > 0 && tick <= toggles[i - 1]) return null;
  }

  const fight = startFight(setup);
  let reeling = false;
  let index = 0;
  while (!fight.result) {
    if (toggles[index] === fight.tick) {
      reeling = !reeling;
      index++;
    }
    stepFight(fight, reeling);
  }
  return index === toggles.length ? fight : null;
}

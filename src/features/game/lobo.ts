import type { Point } from "./types.ts";

/**
 * El Lobo: what he is doing and where he is. No Three.js here; the figure in
 * features/venues/lobo.ts follows this.
 *
 * dancing → stopping → crouching → howling → rising → running → tuning →
 * playing (the radio is his) → leaving → returning → dancing
 */
export type LoboState =
  | "dancing" | "stopping" | "crouching" | "howling" | "rising"
  | "running" | "tuning" | "playing" | "leaving" | "returning";

/** What the rest of the game has to do about it. */
export type LoboEvent = "howl" | "lock" | "unlock";

/** Seconds of the states that only take time. The howl is the length of its sound. */
export const LOBO_SECONDS = {
  stopping: 0.8, crouching: 1.1, howling: 5.2, rising: 0.9, tuning: 1.6, leaving: 0.8,
} as const;
export const LOCK_MS = 10 * 60_000;
const RUN_SPEED = 3.4;
/** Radius of the turns of his way. */
const CORNER = 0.6;

const distance = ([ax, az]: Point, [bx, bz]: Point) => Math.hypot(bx - ax, bz - az);
const towards = (from: Point, to: Point, metres: number): Point => {
  const share = metres / distance(from, to);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
};

/** Rounds the corners of a way, so that he runs it without sharp turns. */
export function roundCorners(points: Point[]): Point[] {
  const way: Point[] = [points[0]];
  // Two corners can meet half way: a step of no length has no direction.
  const add = (point: Point) => {
    if (distance(way[way.length - 1], point) > 0.001) way.push(point);
  };
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i];
    const [before, after] = [points[i - 1], points[i + 1]];
    const from = towards(corner, before, Math.min(CORNER, distance(corner, before) / 2));
    const to = towards(corner, after, Math.min(CORNER, distance(corner, after) / 2));
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      add([0, 1].map((axis) =>
        (1 - t) ** 2 * from[axis] + 2 * (1 - t) * t * corner[axis] + t * t * to[axis]) as Point);
    }
  }
  add(points[points.length - 1]);
  return way;
}

const yawTo = (dx: number, dz: number) => Math.atan2(dx, dz);

export class Lobo {
  state: LoboState = "dancing";
  /** Seconds in this state. */
  time = 0;
  x: number;
  z: number;
  /** Radians: 0 looks towards +z. */
  heading: number;
  /** Metres run since the game began, for the stride. */
  travelled = 0;
  private face: number;
  private lockedUntil = 0;
  private along = 0;
  private readonly way: Point[];
  /** Metres from the dance floor to each point of the way. */
  private readonly marks: number[] = [0];
  private readonly radio: Point;
  private readonly home: number;

  /** `path` goes from his place on the dance floor to the front of the radio. */
  constructor(path: Point[], radio: Point) {
    this.way = roundCorners(path);
    this.way.slice(1).forEach((point, i) => this.marks.push(this.marks[i] + distance(this.way[i], point)));
    this.radio = radio;
    [this.x, this.z] = path[0];
    // On the floor he looks at the door of the club.
    this.home = yawTo(path[2][0] - path[0][0], path[2][1] - path[0][1]);
    this.heading = this.face = this.home;
  }

  get isBusy() {
    return this.state !== "dancing";
  }

  /** Starts the act, unless he is already in it. */
  start(player: { x: number; z: number }): boolean {
    if (this.isBusy) return false;
    this.face = yawTo(player.x - this.x, player.z - this.z);
    this.enter("stopping");
    return true;
  }

  /** Seconds that the radio is still his, or null. */
  lockLeft(now: number): number | null {
    return this.state === "playing" ? Math.max(0, Math.ceil((this.lockedUntil - now) / 1000)) : null;
  }

  update(delta: number, now: number): LoboEvent | null {
    this.time += delta;
    const event = this.advance(delta, now);
    const turn = this.face - this.heading;
    // The short way round.
    this.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, delta * 9);
    return event;
  }

  private enter(state: LoboState) {
    this.state = state;
    this.time = 0;
  }

  private advance(delta: number, now: number): LoboEvent | null {
    const { state, time } = this;
    const isOver = state in LOBO_SECONDS && time >= LOBO_SECONDS[state as keyof typeof LOBO_SECONDS];
    if (state === "stopping" && isOver) this.enter("crouching");
    else if (state === "crouching" && isOver) {
      this.enter("howling");
      return "howl";
    } else if (state === "howling" && isOver) this.enter("rising");
    else if (state === "rising" && isOver) this.enter("running");
    else if (state === "running" && this.run(delta, 1)) {
      this.face = yawTo(this.radio[0] - this.x, this.radio[1] - this.z);
      this.enter("tuning");
    } else if (state === "tuning" && isOver) {
      // Turns his back on the radio, towards the platform.
      this.face += Math.PI;
      this.lockedUntil = now + LOCK_MS;
      this.enter("playing");
      return "lock";
    } else if (state === "playing" && now >= this.lockedUntil) {
      this.enter("leaving");
      return "unlock";
    } else if (state === "leaving" && isOver) this.enter("returning");
    else if (state === "returning" && this.run(delta, -1)) {
      this.face = this.home;
      this.enter("dancing");
    }
    return null;
  }

  /** Advances along the way, forwards or back. True when he arrives. */
  private run(delta: number, direction: 1 | -1): boolean {
    const length = this.marks[this.marks.length - 1];
    const left = direction === 1 ? length - this.along : this.along;
    // Starts and stops without jerks.
    const speed = RUN_SPEED * Math.min(1, 0.35 + this.time * 1.4, 0.3 + left * 0.8);
    const metres = Math.min(left, speed * delta);
    this.along += metres * direction;
    this.travelled += metres;

    let i = 1;
    while (i < this.marks.length - 1 && this.marks[i] < this.along) i++;
    const [from, to] = [this.way[i - 1], this.way[i]];
    [this.x, this.z] = towards(from, to, Math.max(0, this.along - this.marks[i - 1]));
    this.face = yawTo((to[0] - from[0]) * direction, (to[1] - from[1]) * direction);
    return left - metres < 0.001;
  }
}
